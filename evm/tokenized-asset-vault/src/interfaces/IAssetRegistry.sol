// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title IAssetRegistry
 * @notice The slice of the registry a vault depends on. A vault only needs to
 *         know whether issuance and redemption are currently permitted for its
 *         asset; it should not reach into registry internals. Keeping the
 *         dependency this narrow lets the registry implementation evolve without
 *         touching vault code.
 */
interface IAssetRegistry {
    /// @notice True when new shares may be issued against `assetId`.
    function isIssuable(bytes32 assetId) external view returns (bool);

    /// @notice True when existing shares may be redeemed for `assetId`.
    function isRedeemable(bytes32 assetId) external view returns (bool);
}
