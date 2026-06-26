// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice Royalty share, expressed in basis points (1% = 100 bps).
///         Multiple parts let a token split royalties across creators, which is
///         the main thing ERC2981 cannot express on its own.
library LibPart {
    struct Part {
        address payable account;
        uint96 value;
    }

    bytes32 internal constant TYPEHASH = keccak256("Part(address account,uint96 value)");

    function hash(Part calldata part) internal pure returns (bytes32) {
        return keccak256(abi.encode(TYPEHASH, part.account, part.value));
    }
}
