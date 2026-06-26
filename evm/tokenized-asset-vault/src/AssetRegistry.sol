// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {IAssetRegistry} from "./interfaces/IAssetRegistry.sol";

/**
 * @title AssetRegistry
 * @notice On-chain catalogue and lifecycle controller for tokenized real-world
 *         assets. Holds no funds. It records which assets exist, who verified
 *         them, their current status, and a pointer to off-chain documentation
 *         (legal wrapper, disclosures, audit reports). Vaults read this registry
 *         to decide whether issuance or redemption is allowed for a given asset.
 *
 *         Lifecycle:
 *           Pending   registered, not yet usable
 *           Active    verified, issuance and redemption allowed
 *           Suspended issuance halted, redemption still allowed (soft stop)
 *           Retired   wind-down, issuance halted permanently, redemption allowed
 *
 *         Roles are split on purpose so that registration, verification and
 *         emergency control can sit with different operators or multisigs.
 *         Pausing the registry is a system-wide issuance kill switch: it stops
 *         every dependent vault from minting new shares, but never blocks
 *         redemptions, so holders can always exit.
 */
contract AssetRegistry is IAssetRegistry, AccessControl, Pausable {
    bytes32 public constant REGISTRAR_ROLE = keccak256("REGISTRAR_ROLE");
    bytes32 public constant VERIFIER_ROLE = keccak256("VERIFIER_ROLE");
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");

    enum Status {
        None,
        Pending,
        Active,
        Suspended,
        Retired
    }

    struct Asset {
        Status status;
        address registrar;
        uint64 registeredAt;
        uint64 verifiedAt;
        string uri;
    }

    mapping(bytes32 => Asset) private _assets;

    event AssetRegistered(bytes32 indexed assetId, address indexed registrar, string uri);
    event AssetVerified(bytes32 indexed assetId, address indexed verifier);
    event AssetStatusChanged(
        bytes32 indexed assetId, Status indexed previous, Status indexed current
    );
    event AssetUriUpdated(bytes32 indexed assetId, string uri);

    error AssetAlreadyExists(bytes32 assetId);
    error AssetUnknown(bytes32 assetId);
    error InvalidTransition(Status from, Status to);
    error EmptyUri();
    error ZeroAssetId();
    error ZeroAddress();

    constructor(address admin) {
        if (admin == address(0)) revert ZeroAddress();
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(REGISTRAR_ROLE, admin);
        _grantRole(VERIFIER_ROLE, admin);
        _grantRole(PAUSER_ROLE, admin);
    }

    // Registration

    /// @notice Register a new asset in Pending status.
    /// @param assetId Caller-chosen identifier, must be non-zero and unused.
    /// @param uri Pointer to off-chain documentation for the asset.
    function registerAsset(bytes32 assetId, string calldata uri)
        external
        onlyRole(REGISTRAR_ROLE)
        whenNotPaused
    {
        if (assetId == bytes32(0)) revert ZeroAssetId();
        if (bytes(uri).length == 0) revert EmptyUri();
        if (_assets[assetId].status != Status.None) revert AssetAlreadyExists(assetId);

        _assets[assetId] = Asset({
            status: Status.Pending,
            registrar: msg.sender,
            registeredAt: uint64(block.timestamp),
            verifiedAt: 0,
            uri: uri
        });

        emit AssetRegistered(assetId, msg.sender, uri);
        emit AssetStatusChanged(assetId, Status.None, Status.Pending);
    }

    /// @notice Update the off-chain documentation pointer.
    function setAssetUri(bytes32 assetId, string calldata uri) external onlyRole(REGISTRAR_ROLE) {
        if (bytes(uri).length == 0) revert EmptyUri();
        Asset storage a = _assets[assetId];
        if (a.status == Status.None) revert AssetUnknown(assetId);
        a.uri = uri;
        emit AssetUriUpdated(assetId, uri);
    }

    // Lifecycle transitions

    /// @notice Verify a Pending asset and move it to Active.
    function verifyAsset(bytes32 assetId) external onlyRole(VERIFIER_ROLE) whenNotPaused {
        Asset storage a = _assets[assetId];
        if (a.status != Status.Pending) revert InvalidTransition(a.status, Status.Active);
        a.status = Status.Active;
        a.verifiedAt = uint64(block.timestamp);
        emit AssetVerified(assetId, msg.sender);
        emit AssetStatusChanged(assetId, Status.Pending, Status.Active);
    }

    /// @notice Soft-stop issuance for an Active asset. Redemption stays open.
    function suspendAsset(bytes32 assetId) external onlyRole(VERIFIER_ROLE) {
        _setStatus(assetId, Status.Active, Status.Suspended);
    }

    /// @notice Re-enable a Suspended asset.
    function resumeAsset(bytes32 assetId) external onlyRole(VERIFIER_ROLE) {
        _setStatus(assetId, Status.Suspended, Status.Active);
    }

    /// @notice Permanently wind an asset down. Issuance stops, redemption stays.
    /// @dev Allowed from either Active or Suspended. Retired is terminal.
    function retireAsset(bytes32 assetId) external onlyRole(VERIFIER_ROLE) {
        Asset storage a = _assets[assetId];
        if (a.status != Status.Active && a.status != Status.Suspended) {
            revert InvalidTransition(a.status, Status.Retired);
        }
        Status previous = a.status;
        a.status = Status.Retired;
        emit AssetStatusChanged(assetId, previous, Status.Retired);
    }

    // Emergency control

    function pause() external onlyRole(PAUSER_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(PAUSER_ROLE) {
        _unpause();
    }

    // Views consumed by vaults

    /// @inheritdoc IAssetRegistry
    function isIssuable(bytes32 assetId) external view returns (bool) {
        return !paused() && _assets[assetId].status == Status.Active;
    }

    /// @inheritdoc IAssetRegistry
    function isRedeemable(bytes32 assetId) external view returns (bool) {
        Status s = _assets[assetId].status;
        return s == Status.Active || s == Status.Suspended || s == Status.Retired;
    }

    function statusOf(bytes32 assetId) external view returns (Status) {
        return _assets[assetId].status;
    }

    function getAsset(bytes32 assetId) external view returns (Asset memory) {
        Asset memory a = _assets[assetId];
        if (a.status == Status.None) revert AssetUnknown(assetId);
        return a;
    }

    // Internal

    function _setStatus(bytes32 assetId, Status expected, Status next) private {
        Asset storage a = _assets[assetId];
        if (a.status != expected) revert InvalidTransition(a.status, next);
        a.status = next;
        emit AssetStatusChanged(assetId, expected, next);
    }
}
