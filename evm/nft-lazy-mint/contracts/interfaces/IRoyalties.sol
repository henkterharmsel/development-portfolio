// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {LibPart} from "../libraries/LibPart.sol";

/// @notice Multi-recipient royalty lookup. Marketplaces that understand split
///         royalties read this; ERC2981 is also implemented for the ones that do
///         not.
interface IRoyalties {
    function getRoyalties(uint256 tokenId) external view returns (LibPart.Part[] memory);
}
