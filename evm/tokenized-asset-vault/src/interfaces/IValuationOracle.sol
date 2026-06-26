// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title IValuationOracle
 * @notice Minimal pull oracle for off-chain asset valuations.
 *
 *         A valuation is the settlement-token value of one whole vault share
 *         (1e18 share units), expressed in the settlement token's own smallest
 *         unit. For a 6-decimal stablecoin a price of 1_050_000 means one share
 *         is worth 1.05 settlement tokens.
 *
 *         Trust assumptions, stated plainly because they decide the risk model:
 *         - The price is produced off-chain. Whoever controls the oracle
 *           controls issuance and redemption pricing. This is an operator-trusted
 *           valuation, not a market price discovered on-chain.
 *         - `updatedAt` is informational. Consumers must enforce their own
 *           staleness window and must not assume the oracle keeps prices fresh.
 *         - An active asset is never expected to price at zero. Consumers should
 *           reject a zero price rather than mint or burn against it.
 */
interface IValuationOracle {
    /// @notice Current valuation for `assetId`.
    /// @param assetId Identifier shared with the registry and the vault.
    /// @return pricePerShare Settlement value of one whole (1e18) share.
    /// @return updatedAt Unix timestamp the price was last written.
    function valuation(bytes32 assetId)
        external
        view
        returns (uint256 pricePerShare, uint256 updatedAt);
}
