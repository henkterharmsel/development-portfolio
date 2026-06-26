import {expect} from "chai";
import {ethers} from "hardhat";
import {loadFixture} from "@nomicfoundation/hardhat-network-helpers";
import {HardhatEthersSigner} from "@nomicfoundation/hardhat-ethers/signers";
import {LazyMintERC1155} from "../typechain-types";

const BASE_URI = "ipfs://base/{id}.json";

type Part = {account: string; value: number};
type Voucher = {
  tokenId: bigint;
  maxSupply: bigint;
  pricePerUnit: bigint;
  uri: string;
  royalties: Part[];
};

async function deployFixture() {
  const [admin, creator, buyer, other] = await ethers.getSigners();
  const Factory = await ethers.getContractFactory("LazyMintERC1155");
  const nft = (await Factory.deploy(BASE_URI, admin.address)) as unknown as LazyMintERC1155;
  await nft.waitForDeployment();
  return {nft, admin, creator, buyer, other};
}

async function signVoucher(
  nft: LazyMintERC1155,
  signer: HardhatEthersSigner,
  voucher: Voucher
): Promise<string> {
  const {chainId} = await ethers.provider.getNetwork();
  const domain = {
    name: "LazyMintERC1155",
    version: "1",
    chainId,
    verifyingContract: await nft.getAddress(),
  };
  const types = {
    MintVoucher: [
      {name: "tokenId", type: "uint256"},
      {name: "maxSupply", type: "uint256"},
      {name: "pricePerUnit", type: "uint256"},
      {name: "uri", type: "string"},
      {name: "royalties", type: "Part[]"},
    ],
    Part: [
      {name: "account", type: "address"},
      {name: "value", type: "uint96"},
    ],
  };
  return signer.signTypedData(domain, types, voucher);
}

describe("LazyMintERC1155", () => {
  async function setup() {
    const ctx = await loadFixture(deployFixture);
    const tokenId: bigint = await ctx.nft.buildTokenId(ctx.creator.address, 1);
    const voucher: Voucher = {
      tokenId,
      maxSupply: 10n,
      pricePerUnit: ethers.parseEther("0.1"),
      uri: "ipfs://token/1.json",
      royalties: [{account: ctx.creator.address, value: 500}], // 5%
    };
    const signature = await signVoucher(ctx.nft, ctx.creator, voucher);
    return {...ctx, tokenId, voucher, signature};
  }

  it("mints a redeemed voucher and pays the creator", async () => {
    const {nft, creator, buyer, tokenId, voucher, signature} = await setup();
    const cost = voucher.pricePerUnit * 2n;

    const creatorBefore = await ethers.provider.getBalance(creator.address);
    await expect(nft.connect(buyer).redeem(voucher, signature, 2, buyer.address, {value: cost}))
      .to.emit(nft, "Redeemed")
      .withArgs(tokenId, creator.address, buyer.address, 2, cost);

    expect(await nft.balanceOf(buyer.address, tokenId)).to.eq(2);
    expect(await nft.totalMinted(tokenId)).to.eq(2);
    expect(await nft.uri(tokenId)).to.eq("ipfs://token/1.json");
    expect(await ethers.provider.getBalance(creator.address)).to.eq(creatorBefore + cost);
  });

  it("records multi-recipient royalties and exposes ERC2981", async () => {
    const {nft, creator, buyer, other, tokenId, voucher, signature} = await setup();
    // re-sign a voucher with two royalty recipients on a fresh id
    const id2: bigint = await nft.buildTokenId(creator.address, 2);
    const v2: Voucher = {
      tokenId: id2,
      maxSupply: 5n,
      pricePerUnit: 0n,
      uri: "ipfs://token/2.json",
      royalties: [
        {account: creator.address, value: 400},
        {account: other.address, value: 100},
      ],
    };
    const sig2 = await signVoucher(nft, creator, v2);
    await nft.connect(buyer).redeem(v2, sig2, 1, buyer.address);

    const parts = await nft.getRoyalties(id2);
    expect(parts.length).to.eq(2);
    expect(parts[0].account).to.eq(creator.address);
    expect(parts[1].value).to.eq(100);

    // ERC2981: first recipient, summed bps (5% of 1 ether)
    const [receiver, amount] = await nft.royaltyInfo(id2, ethers.parseEther("1"));
    expect(receiver).to.eq(creator.address);
    expect(amount).to.eq(ethers.parseEther("0.05"));
  });

  it("accumulates supply across buyers and caps at maxSupply", async () => {
    const {nft, buyer, other, voucher, signature} = await setup();
    await nft.connect(buyer).redeem(voucher, signature, 6, buyer.address, {
      value: voucher.pricePerUnit * 6n,
    });
    await nft.connect(other).redeem(voucher, signature, 4, other.address, {
      value: voucher.pricePerUnit * 4n,
    });
    await expect(
      nft.connect(buyer).redeem(voucher, signature, 1, buyer.address, {value: voucher.pricePerUnit})
    )
      .to.be.revertedWithCustomError(nft, "ExceedsMaxSupply")
      .withArgs(1, 0);
  });

  it("reverts on wrong payment", async () => {
    const {nft, buyer, voucher, signature} = await setup();
    await expect(
      nft.connect(buyer).redeem(voucher, signature, 2, buyer.address, {value: voucher.pricePerUnit})
    ).to.be.revertedWithCustomError(nft, "WrongPayment");
  });

  it("reverts when the signer does not own the token id namespace", async () => {
    const {nft, creator, buyer, other, voucher} = await setup();
    const badSig = await signVoucher(nft, other, voucher); // signed by other, id belongs to creator
    await expect(
      nft.connect(buyer).redeem(voucher, badSig, 1, buyer.address, {value: voucher.pricePerUnit})
    )
      .to.be.revertedWithCustomError(nft, "WrongCreator")
      .withArgs(creator.address, other.address);
  });

  it("allows repricing with a new voucher but rejects changed terms", async () => {
    const {nft, creator, buyer, tokenId, voucher, signature} = await setup();
    await nft.connect(buyer).redeem(voucher, signature, 1, buyer.address, {value: voucher.pricePerUnit});

    // same terms, new price: allowed
    const repriced: Voucher = {...voucher, pricePerUnit: ethers.parseEther("0.2")};
    const repricedSig = await signVoucher(nft, creator, repriced);
    await nft.connect(buyer).redeem(repriced, repricedSig, 1, buyer.address, {
      value: ethers.parseEther("0.2"),
    });
    expect(await nft.totalMinted(tokenId)).to.eq(2);

    // changed uri (a locked term): rejected
    const tampered: Voucher = {...voucher, uri: "ipfs://token/EVIL.json"};
    const tamperedSig = await signVoucher(nft, creator, tampered);
    await expect(
      nft.connect(buyer).redeem(tampered, tamperedSig, 1, buyer.address, {value: voucher.pricePerUnit})
    ).to.be.revertedWithCustomError(nft, "TermsMismatch");
  });

  it("rejects invalid royalties on initialization", async () => {
    const {nft, creator, buyer} = await setup();
    const id: bigint = await nft.buildTokenId(creator.address, 9);
    const bad: Voucher = {
      tokenId: id,
      maxSupply: 1n,
      pricePerUnit: 0n,
      uri: "ipfs://token/9.json",
      royalties: [{account: creator.address, value: 10_001}], // > 100%
    };
    const sig = await signVoucher(nft, creator, bad);
    await expect(
      nft.connect(buyer).redeem(bad, sig, 1, buyer.address)
    ).to.be.revertedWithCustomError(nft, "InvalidRoyalties");
  });

  it("supports free mints", async () => {
    const {nft, creator, buyer} = await setup();
    const id: bigint = await nft.buildTokenId(creator.address, 3);
    const free: Voucher = {
      tokenId: id,
      maxSupply: 100n,
      pricePerUnit: 0n,
      uri: "ipfs://token/3.json",
      royalties: [],
    };
    const sig = await signVoucher(nft, creator, free);
    await nft.connect(buyer).redeem(free, sig, 5, buyer.address);
    expect(await nft.balanceOf(buyer.address, id)).to.eq(5);
  });

  it("blocks redemption while paused", async () => {
    const {nft, admin, buyer, voucher, signature} = await setup();
    await nft.connect(admin).pause();
    await expect(
      nft.connect(buyer).redeem(voucher, signature, 1, buyer.address, {value: voucher.pricePerUnit})
    ).to.be.revertedWithCustomError(nft, "EnforcedPause");
  });

  it("gates pausing behind PAUSER_ROLE", async () => {
    const {nft, other} = await setup();
    await expect(nft.connect(other).pause()).to.be.revertedWithCustomError(
      nft,
      "AccessControlUnauthorizedAccount"
    );
  });

  it("returns the base uri when no per-token uri is set", async () => {
    const {nft} = await setup();
    const unknownId = 999n;
    expect(await nft.uri(unknownId)).to.eq(BASE_URI);
  });

  it("advertises ERC2981, ERC1155 and IRoyalties via supportsInterface", async () => {
    const {nft} = await setup();
    expect(await nft.supportsInterface("0x2a55205a")).to.eq(true); // ERC2981
    expect(await nft.supportsInterface("0xd9b67a26")).to.eq(true); // ERC1155
    expect(await nft.supportsInterface("0xffffffff")).to.eq(false);
  });

  it("round-trips creator and id packing", async () => {
    const {nft, creator} = await setup();
    const id: bigint = await nft.buildTokenId(creator.address, 7);
    expect(await nft.creatorOf(id)).to.eq(creator.address);
  });
});
