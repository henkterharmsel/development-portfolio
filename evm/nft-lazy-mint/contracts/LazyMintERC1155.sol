// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC1155Pausable, ERC1155} from "@openzeppelin/contracts/token/ERC1155/extensions/ERC1155Pausable.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {IERC2981} from "@openzeppelin/contracts/interfaces/IERC2981.sol";
import {IERC165} from "@openzeppelin/contracts/utils/introspection/IERC165.sol";
import {LibPart} from "./libraries/LibPart.sol";
import {LibTokenId} from "./libraries/LibTokenId.sol";
import {IRoyalties} from "./interfaces/IRoyalties.sol";

/**
 * @title LazyMintERC1155
 * @notice Permissionless lazy-mint ERC1155. A creator signs a voucher off-chain
 *         describing a token (id, supply cap, per-unit price, metadata URI and
 *         royalty split). Nothing is on-chain until a buyer redeems the voucher:
 *         the redemption verifies the signature, mints to the buyer and forwards
 *         payment to the creator. The creator pays no gas to list.
 *
 *         No minter allowlist is needed. A token id carries its creator in its
 *         high bits (see LibTokenId), so the contract can require that a voucher
 *         was signed by the address that owns that id's namespace. A creator can
 *         only mint into their own ids.
 *
 *         Royalties are multi-recipient (LibPart), readable via getRoyalties.
 *         ERC2981 is also implemented for marketplaces that only read the single
 *         -recipient interface; see royaltyInfo for the compatibility caveat.
 */
contract LazyMintERC1155 is ERC1155Pausable, AccessControl, ReentrancyGuard, EIP712, IRoyalties, IERC2981 {
    using LibTokenId for uint256;

    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");
    bytes32 public constant URI_SETTER_ROLE = keccak256("URI_SETTER_ROLE");

    /// @notice Upper bound on a token's total secondary-sale royalty (25%). A
    ///         sanity cap; legitimate royalties sit well below it.
    uint96 public constant MAX_TOTAL_ROYALTY_BPS = 2_500;

    bytes32 private constant VOUCHER_TYPEHASH = keccak256(
        "MintVoucher(uint256 tokenId,uint256 maxSupply,uint256 pricePerUnit,string uri,Part[] royalties)Part(address account,uint96 value)"
    );

    /// @param tokenId Packs creator and index; see LibTokenId.
    /// @param maxSupply Hard cap for this id. Locked on first redemption.
    /// @param pricePerUnit Wei paid to the creator per unit. Not bound into the
    ///        token's locked terms, so a creator can issue vouchers at different
    ///        prices for the same id. An issued voucher cannot be revoked: it
    ///        stays valid up to maxSupply, so re-signing only lowers the
    ///        effective price (an older, cheaper voucher remains usable).
    /// @param uri Per-token metadata URI. Locked on first redemption.
    /// @param royalties Secondary-sale split. Locked on first redemption.
    struct MintVoucher {
        uint256 tokenId;
        uint256 maxSupply;
        uint256 pricePerUnit;
        string uri;
        LibPart.Part[] royalties;
    }

    struct TokenData {
        bool initialized;
        uint256 minted;
        uint256 maxSupply;
        bytes32 termsHash; // binds later vouchers to the locked id, uri, supply, royalties
    }

    mapping(uint256 => TokenData) private _tokens;
    mapping(uint256 => string) private _uris;
    mapping(uint256 => LibPart.Part[]) private _royalties;

    event Redeemed(
        uint256 indexed tokenId, address indexed creator, address indexed to, uint256 amount, uint256 paid
    );
    event TokenInitialized(uint256 indexed tokenId, address indexed creator, uint256 maxSupply, string uri);
    event BaseUriUpdated(string uri);

    error ZeroAmount();
    error ZeroAddress();
    error InvalidSignature();
    error WrongCreator(address expected, address signer);
    error TermsMismatch();
    error ExceedsMaxSupply(uint256 requested, uint256 remaining);
    error WrongPayment(uint256 sent, uint256 expected);
    error PaymentFailed();
    error InvalidRoyalties();

    constructor(string memory baseUri, address admin)
        ERC1155(baseUri)
        EIP712("LazyMintERC1155", "1")
    {
        if (admin == address(0)) revert ZeroAddress();
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(PAUSER_ROLE, admin);
        _grantRole(URI_SETTER_ROLE, admin);
    }

    // Redemption

    /// @notice Redeem a creator-signed voucher: mint `amount` units of the
    ///         voucher's token to `to` and forward payment to the creator.
    /// @dev Anyone may redeem; the voucher's signature is the authorization.
    function redeem(MintVoucher calldata voucher, bytes calldata signature, uint256 amount, address to)
        external
        payable
        nonReentrant
        returns (uint256 tokenId)
    {
        if (amount == 0) revert ZeroAmount();
        if (to == address(0)) revert ZeroAddress();

        tokenId = voucher.tokenId;
        address creator = tokenId.creatorOf();

        address signer = ECDSA.recover(_hashVoucher(voucher), signature);
        if (signer != creator) revert WrongCreator(creator, signer);

        TokenData storage t = _tokens[tokenId];
        bytes32 terms = _termsHash(voucher);
        if (!t.initialized) {
            _initToken(tokenId, creator, voucher, terms);
        } else if (t.termsHash != terms) {
            revert TermsMismatch();
        }

        uint256 remaining = t.maxSupply - t.minted;
        if (amount > remaining) revert ExceedsMaxSupply(amount, remaining);

        uint256 cost = voucher.pricePerUnit * amount;
        if (msg.value != cost) revert WrongPayment(msg.value, cost);

        t.minted += amount;
        _mint(to, tokenId, amount, "");

        if (cost > 0) {
            (bool ok,) = creator.call{value: cost}("");
            if (!ok) revert PaymentFailed();
        }

        emit Redeemed(tokenId, creator, to, amount, cost);
    }

    // Views

    /// @inheritdoc IRoyalties
    function getRoyalties(uint256 tokenId) external view returns (LibPart.Part[] memory) {
        return _royalties[tokenId];
    }

    /// @notice ERC2981 single-recipient view. Returns the first royalty account
    ///         and the summed royalty amount. Marketplaces that need the full
    ///         split must read getRoyalties; this contract does not split or
    ///         enforce payouts on-chain.
    function royaltyInfo(uint256 tokenId, uint256 salePrice)
        external
        view
        returns (address receiver, uint256 royaltyAmount)
    {
        LibPart.Part[] storage parts = _royalties[tokenId];
        if (parts.length == 0) return (address(0), 0);
        uint256 totalBps;
        for (uint256 i = 0; i < parts.length; i++) {
            totalBps += parts[i].value;
        }
        return (parts[0].account, (salePrice * totalBps) / 10_000);
    }

    function uri(uint256 tokenId) public view override returns (string memory) {
        string memory tokenUri = _uris[tokenId];
        return bytes(tokenUri).length > 0 ? tokenUri : super.uri(tokenId);
    }

    function totalMinted(uint256 tokenId) external view returns (uint256) {
        return _tokens[tokenId].minted;
    }

    function maxSupply(uint256 tokenId) external view returns (uint256) {
        return _tokens[tokenId].maxSupply;
    }

    function creatorOf(uint256 tokenId) external pure returns (address) {
        return LibTokenId.creatorOf(tokenId);
    }

    function buildTokenId(address creator, uint96 index) external pure returns (uint256) {
        return LibTokenId.build(creator, index);
    }

    // Admin

    function setBaseURI(string calldata newBaseUri) external onlyRole(URI_SETTER_ROLE) {
        _setURI(newBaseUri);
        emit BaseUriUpdated(newBaseUri);
    }

    function pause() external onlyRole(PAUSER_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(PAUSER_ROLE) {
        _unpause();
    }

    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC1155, AccessControl, IERC165)
        returns (bool)
    {
        return interfaceId == type(IERC2981).interfaceId || interfaceId == type(IRoyalties).interfaceId
            || super.supportsInterface(interfaceId);
    }

    // Internal

    function _initToken(uint256 tokenId, address creator, MintVoucher calldata voucher, bytes32 terms) private {
        uint256 totalBps;
        uint256 len = voucher.royalties.length;
        for (uint256 i = 0; i < len; i++) {
            LibPart.Part calldata p = voucher.royalties[i];
            if (p.account == address(0) || p.value == 0) revert InvalidRoyalties();
            totalBps += p.value;
            _royalties[tokenId].push(p);
        }
        if (totalBps > MAX_TOTAL_ROYALTY_BPS) revert InvalidRoyalties();

        _tokens[tokenId] =
            TokenData({initialized: true, minted: 0, maxSupply: voucher.maxSupply, termsHash: terms});
        _uris[tokenId] = voucher.uri;

        emit TokenInitialized(tokenId, creator, voucher.maxSupply, voucher.uri);
    }

    /// @dev Binds reusable vouchers to the immutable properties of a token id.
    ///      Price is excluded so vouchers at different prices share one id. Since
    ///      an issued voucher cannot be revoked, this only lets price ratchet down.
    function _termsHash(MintVoucher calldata voucher) private pure returns (bytes32) {
        return keccak256(
            abi.encode(voucher.tokenId, voucher.maxSupply, keccak256(bytes(voucher.uri)), _hashRoyalties(voucher.royalties))
        );
    }

    function _hashVoucher(MintVoucher calldata voucher) private view returns (bytes32) {
        return _hashTypedDataV4(
            keccak256(
                abi.encode(
                    VOUCHER_TYPEHASH,
                    voucher.tokenId,
                    voucher.maxSupply,
                    voucher.pricePerUnit,
                    keccak256(bytes(voucher.uri)),
                    _hashRoyalties(voucher.royalties)
                )
            )
        );
    }

    function _hashRoyalties(LibPart.Part[] calldata royalties) private pure returns (bytes32) {
        bytes32[] memory hashes = new bytes32[](royalties.length);
        for (uint256 i = 0; i < royalties.length; i++) {
            hashes[i] = LibPart.hash(royalties[i]);
        }
        return keccak256(abi.encodePacked(hashes));
    }
}
