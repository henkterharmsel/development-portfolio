// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IValuationOracle} from "./interfaces/IValuationOracle.sol";
import {IAssetRegistry} from "./interfaces/IAssetRegistry.sol";

/**
 * @title TokenizedAssetVault
 * @notice Fractional-ownership vault for a single tokenized real-world asset.
 *         Shares are this contract's own ERC20. Deposits and redemptions are
 *         priced at the asset's net asset value, read from a valuation oracle,
 *         and gated by the asset's lifecycle status in an AssetRegistry.
 *
 *         This is an ERC4626-inspired design, intentionally not ERC4626
 *         compliant. A compliant vault prices shares from the ratio of held
 *         assets to supply, which assumes every backing asset lives on-chain.
 *         A real-world asset does not: settlement tokens are moved off-chain to
 *         fund the underlying, and the share price tracks an off-chain
 *         valuation. Pricing therefore comes from the oracle, not from the
 *         contract balance. See docs/ARCHITECTURE.md for the full rationale.
 *
 *         Money flow:
 *           deposit             settlement in,  shares minted at NAV
 *           withdrawLiquidity   settlement out to fund the off-chain asset
 *           provisionLiquidity  settlement back in to honor redemptions
 *           redeem              shares burned, settlement out at NAV
 *
 *         Trust assumptions:
 *         - The oracle operator sets the price holders transact at.
 *         - On-chain redemption is bounded by on-chain settlement liquidity.
 *           If the operator has moved funds off-chain, redemptions revert with
 *           InsufficientLiquidity until liquidity is provisioned back. This is a
 *           primary-issuance model, not a secondary market or an AMM.
 *         - Because pricing is oracle-driven and independent of the contract
 *           balance, the ERC4626 first-depositor inflation attack does not
 *           apply: donating settlement tokens does not move the share price.
 */
contract TokenizedAssetVault is ERC20, AccessControl, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    /// @dev One whole share, used as the fixed-point scale for NAV math.
    uint256 private constant ONE_SHARE = 1e18;

    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");
    bytes32 public constant ORACLE_ADMIN_ROLE = keccak256("ORACLE_ADMIN_ROLE");
    bytes32 public constant LIQUIDITY_ROLE = keccak256("LIQUIDITY_ROLE");

    IERC20 public immutable settlement;
    IAssetRegistry public immutable registry;
    bytes32 public immutable assetId;

    IValuationOracle public oracle;
    uint256 public maxStaleness;

    event Deposit(
        address indexed caller,
        address indexed receiver,
        uint256 assets,
        uint256 shares,
        uint256 pricePerShare
    );
    event Redeem(
        address indexed caller,
        address indexed receiver,
        address indexed owner,
        uint256 assets,
        uint256 shares,
        uint256 pricePerShare
    );
    event LiquidityProvisioned(address indexed from, uint256 assets);
    event LiquidityWithdrawn(address indexed to, uint256 assets);
    event OracleUpdated(address indexed previous, address indexed current);
    event MaxStalenessUpdated(uint256 previous, uint256 current);

    error NotIssuable(bytes32 assetId);
    error NotRedeemable(bytes32 assetId);
    error StalePrice(uint256 updatedAt, uint256 maxStaleness);
    error ZeroPrice();
    error ZeroAmount();
    error ZeroShares();
    error ZeroAddress();
    error ZeroAssetId();
    error InsufficientLiquidity(uint256 requested, uint256 available);

    constructor(
        string memory name_,
        string memory symbol_,
        IERC20 settlement_,
        IAssetRegistry registry_,
        bytes32 assetId_,
        IValuationOracle oracle_,
        uint256 maxStaleness_,
        address admin
    ) ERC20(name_, symbol_) {
        if (
            address(settlement_) == address(0) || address(registry_) == address(0)
                || address(oracle_) == address(0) || admin == address(0)
        ) revert ZeroAddress();
        if (assetId_ == bytes32(0)) revert ZeroAssetId();

        settlement = settlement_;
        registry = registry_;
        assetId = assetId_;
        oracle = oracle_;
        maxStaleness = maxStaleness_;

        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(PAUSER_ROLE, admin);
        _grantRole(ORACLE_ADMIN_ROLE, admin);
        _grantRole(LIQUIDITY_ROLE, admin);
    }

    // Issuance and redemption

    /// @notice Deposit `assets` settlement tokens and mint shares at current NAV.
    /// @dev Shares round down so dust never mints value out of the vault.
    function deposit(uint256 assets, address receiver)
        external
        nonReentrant
        whenNotPaused
        returns (uint256 shares)
    {
        if (assets == 0) revert ZeroAmount();
        if (receiver == address(0)) revert ZeroAddress();
        if (!registry.isIssuable(assetId)) revert NotIssuable(assetId);

        uint256 price = _freshPrice();
        shares = (assets * ONE_SHARE) / price;
        if (shares == 0) revert ZeroShares();

        settlement.safeTransferFrom(msg.sender, address(this), assets);
        _mint(receiver, shares);

        emit Deposit(msg.sender, receiver, assets, shares, price);
    }

    /// @notice Burn `shares` and return settlement tokens at current NAV.
    /// @dev Assets round down. Bounded by on-chain liquidity; reverts otherwise.
    function redeem(uint256 shares, address receiver, address owner)
        external
        nonReentrant
        whenNotPaused
        returns (uint256 assets)
    {
        if (shares == 0) revert ZeroShares();
        if (receiver == address(0)) revert ZeroAddress();
        if (!registry.isRedeemable(assetId)) revert NotRedeemable(assetId);

        uint256 price = _freshPrice();
        assets = (shares * price) / ONE_SHARE;
        if (assets == 0) revert ZeroAmount();

        uint256 available = settlement.balanceOf(address(this));
        if (assets > available) revert InsufficientLiquidity(assets, available);

        if (msg.sender != owner) {
            _spendAllowance(owner, msg.sender, shares);
        }
        _burn(owner, shares);
        settlement.safeTransfer(receiver, assets);

        emit Redeem(msg.sender, receiver, owner, assets, shares, price);
    }

    // Liquidity management (operator bridges on-chain settlement and the asset)

    /// @notice Add settlement liquidity without minting shares, to back redemptions.
    function provisionLiquidity(uint256 assets) external onlyRole(LIQUIDITY_ROLE) {
        if (assets == 0) revert ZeroAmount();
        settlement.safeTransferFrom(msg.sender, address(this), assets);
        emit LiquidityProvisioned(msg.sender, assets);
    }

    /// @notice Move settlement off-chain to fund the underlying asset.
    /// @dev Does not touch share supply. Reducing liquidity below outstanding
    ///      NAV is expected during normal operation and is the operator's
    ///      responsibility to manage against redemption demand.
    function withdrawLiquidity(uint256 assets, address to) external onlyRole(LIQUIDITY_ROLE) {
        if (assets == 0) revert ZeroAmount();
        if (to == address(0)) revert ZeroAddress();
        uint256 available = settlement.balanceOf(address(this));
        if (assets > available) revert InsufficientLiquidity(assets, available);
        settlement.safeTransfer(to, assets);
        emit LiquidityWithdrawn(to, assets);
    }

    // Configuration

    function setOracle(IValuationOracle newOracle) external onlyRole(ORACLE_ADMIN_ROLE) {
        if (address(newOracle) == address(0)) revert ZeroAddress();
        emit OracleUpdated(address(oracle), address(newOracle));
        oracle = newOracle;
    }

    function setMaxStaleness(uint256 newMaxStaleness) external onlyRole(ORACLE_ADMIN_ROLE) {
        emit MaxStalenessUpdated(maxStaleness, newMaxStaleness);
        maxStaleness = newMaxStaleness;
    }

    function pause() external onlyRole(PAUSER_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(PAUSER_ROLE) {
        _unpause();
    }

    // Views

    /// @notice Settlement value of one whole share, per the oracle. Reverts if stale.
    function pricePerShare() external view returns (uint256) {
        return _freshPrice();
    }

    /// @notice Shares minted for `assets` at the current price (rounded down).
    function previewDeposit(uint256 assets) external view returns (uint256) {
        return (assets * ONE_SHARE) / _freshPrice();
    }

    /// @notice Settlement returned for `shares` at the current price (rounded down).
    function previewRedeem(uint256 shares) external view returns (uint256) {
        return (shares * _freshPrice()) / ONE_SHARE;
    }

    /// @notice NAV of all outstanding shares in settlement terms.
    function totalManagedValue() external view returns (uint256) {
        return (totalSupply() * _freshPrice()) / ONE_SHARE;
    }

    /// @notice Settlement tokens currently available on-chain for redemptions.
    function liquidity() external view returns (uint256) {
        return settlement.balanceOf(address(this));
    }

    /// @notice Settlement token address. Provided for tooling familiarity only;
    ///         this vault is not a compliant ERC4626.
    function asset() external view returns (address) {
        return address(settlement);
    }

    // Internal

    /// @dev Reads the oracle and enforces a non-zero, non-stale price.
    ///      A future-dated timestamp is treated as stale rather than reverting
    ///      with an arithmetic panic.
    function _freshPrice() private view returns (uint256 price) {
        uint256 updatedAt;
        (price, updatedAt) = oracle.valuation(assetId);
        if (price == 0) revert ZeroPrice();
        if (updatedAt > block.timestamp || block.timestamp - updatedAt > maxStaleness) {
            revert StalePrice(updatedAt, maxStaleness);
        }
    }
}
