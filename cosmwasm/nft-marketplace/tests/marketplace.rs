use cosmwasm_std::{coin, coins, to_json_binary, Addr, Decimal, Empty, Uint128};
use cw721::msg::{CollectionExtensionMsg, OwnerOfResponse, RoyaltyInfoResponse};
use cw721_base::msg::{ExecuteMsg as NftExecuteMsg, InstantiateMsg as NftInstantiateMsg, QueryMsg as NftQueryMsg};
use cw_multi_test::{App, BankSudo, Contract, ContractWrapper, Executor, SudoMsg};

use nft_marketplace::error::ContractError;
use nft_marketplace::msg::{ExecuteMsg, InstantiateMsg, ListNft, ListingResponse, ListingsResponse};
use nft_marketplace::state::Config;

const DENOM: &str = "ucosm";
const PRICE: u128 = 1_000;
const FEE_BPS: u64 = 250; // 2.5%
const ROYALTY_PCT: u64 = 5; // collection royalty on the default test collection

fn marketplace_code() -> Box<dyn Contract<Empty>> {
    Box::new(ContractWrapper::new(
        nft_marketplace::contract::execute,
        nft_marketplace::contract::instantiate,
        nft_marketplace::contract::query,
    ))
}

fn nft_code() -> Box<dyn Contract<Empty>> {
    Box::new(ContractWrapper::new(
        cw721_base::entry::execute,
        cw721_base::entry::instantiate,
        cw721_base::entry::query,
    ))
}

struct Suite {
    app: App,
    marketplace: Addr,
    nft: Addr,       // collection with a 5% royalty
    nft_plain: Addr, // collection without royalties
    owner: Addr,
    seller: Addr,
    buyer: Addr,
    fee_recipient: Addr,
    royalty_recipient: Addr,
}

fn setup() -> Suite {
    let mut app = App::default();
    let owner = app.api().addr_make("owner");
    let seller = app.api().addr_make("seller");
    let buyer = app.api().addr_make("buyer");
    let fee_recipient = app.api().addr_make("fee");
    let royalty_recipient = app.api().addr_make("royalty");

    app.sudo(SudoMsg::Bank(BankSudo::Mint {
        to_address: buyer.to_string(),
        amount: coins(PRICE, DENOM),
    }))
    .unwrap();

    let mp_code = app.store_code(marketplace_code());
    let nft_code_id = app.store_code(nft_code());

    let nft = instantiate_nft(&mut app, nft_code_id, &owner, Some((&royalty_recipient, ROYALTY_PCT)));
    let nft_plain = instantiate_nft(&mut app, nft_code_id, &owner, None);

    let marketplace = app
        .instantiate_contract(
            mp_code,
            owner.clone(),
            &InstantiateMsg {
                owner: None,
                platform_fee_bps: FEE_BPS,
                fee_recipient: fee_recipient.to_string(),
            },
            &[],
            "marketplace",
            None,
        )
        .unwrap();

    Suite {
        app,
        marketplace,
        nft,
        nft_plain,
        owner,
        seller,
        buyer,
        fee_recipient,
        royalty_recipient,
    }
}

/// Deploy a cw721 collection, optionally with a collection-level royalty.
fn instantiate_nft(app: &mut App, code_id: u64, owner: &Addr, royalty: Option<(&Addr, u64)>) -> Addr {
    let collection_info_extension = royalty.map(|(recipient, pct)| CollectionExtensionMsg {
        description: Some("test collection".to_string()),
        image: Some("ipfs://image".to_string()),
        external_link: None,
        banner_url: None,
        explicit_content: None,
        start_trading_time: None,
        royalty_info: Some(RoyaltyInfoResponse {
            payment_address: recipient.to_string(),
            share: Decimal::percent(pct),
        }),
    });

    app.instantiate_contract(
        code_id,
        owner.clone(),
        &NftInstantiateMsg {
            name: "Test".into(),
            symbol: "TST".into(),
            collection_info_extension,
            minter: Some(owner.to_string()),
            creator: None,
            withdraw_address: None,
        },
        &[],
        "nft",
        None,
    )
    .unwrap()
}

impl Suite {
    fn mint(&mut self, nft: &Addr, token_id: &str) {
        let msg = NftExecuteMsg::Mint {
            token_id: token_id.to_string(),
            owner: self.seller.to_string(),
            token_uri: None,
            extension: None,
        };
        self.app.execute_contract(self.owner.clone(), nft.clone(), &msg, &[]).unwrap();
    }

    fn list(&mut self, nft: &Addr, token_id: &str, price: u128) -> anyhow::Result<cw_multi_test::AppResponse> {
        let payload = to_json_binary(&ListNft { price: coin(price, DENOM) }).unwrap();
        let send = NftExecuteMsg::SendNft {
            contract: self.marketplace.to_string(),
            token_id: token_id.to_string(),
            msg: payload,
        };
        self.app.execute_contract(self.seller.clone(), nft.clone(), &send, &[])
    }

    fn buy(&mut self, who: &Addr, nft: &Addr, token_id: &str, funds: u128) -> anyhow::Result<cw_multi_test::AppResponse> {
        let msg = ExecuteMsg::Buy {
            collection: nft.to_string(),
            token_id: token_id.to_string(),
        };
        self.app
            .execute_contract(who.clone(), self.marketplace.clone(), &msg, &coins(funds, DENOM))
    }

    fn owner_of(&self, nft: &Addr, token_id: &str) -> String {
        let res: OwnerOfResponse = self
            .app
            .wrap()
            .query_wasm_smart(
                nft.clone(),
                &NftQueryMsg::OwnerOf {
                    token_id: token_id.to_string(),
                    include_expired: None,
                },
            )
            .unwrap();
        res.owner
    }

    fn balance(&self, addr: &Addr) -> u128 {
        self.app.wrap().query_balance(addr, DENOM).unwrap().amount.u128()
    }
}

#[test]
fn buy_splits_funds_and_transfers_nft() {
    let mut s = setup();
    let nft = s.nft.clone();
    s.mint(&nft, "1");
    s.list(&nft, "1", PRICE).unwrap();
    assert_eq!(
        s.owner_of(&nft, "1"),
        s.marketplace.to_string(),
        "marketplace takes custody on listing"
    );

    s.buy(&s.buyer.clone(), &nft, "1", PRICE).unwrap();

    assert_eq!(s.owner_of(&nft, "1"), s.buyer.to_string());
    assert_eq!(s.balance(&s.royalty_recipient), 50); // 5% of 1000
    assert_eq!(s.balance(&s.fee_recipient), 25); // 2.5% of 1000
    assert_eq!(s.balance(&s.seller), 925); // remainder
    assert_eq!(s.balance(&s.buyer), 0);
}

#[test]
fn buy_without_royalty_pays_seller_the_remainder() {
    let mut s = setup();
    let nft = s.nft_plain.clone();
    s.mint(&nft, "2");
    s.list(&nft, "2", PRICE).unwrap();
    s.buy(&s.buyer.clone(), &nft, "2", PRICE).unwrap();

    assert_eq!(s.owner_of(&nft, "2"), s.buyer.to_string());
    assert_eq!(s.balance(&s.royalty_recipient), 0);
    assert_eq!(s.balance(&s.fee_recipient), 25);
    assert_eq!(s.balance(&s.seller), 975);
}

#[test]
fn cancel_returns_nft_to_seller() {
    let mut s = setup();
    let nft = s.nft.clone();
    s.mint(&nft, "1");
    s.list(&nft, "1", PRICE).unwrap();

    let msg = ExecuteMsg::CancelListing {
        collection: nft.to_string(),
        token_id: "1".into(),
    };
    s.app.execute_contract(s.seller.clone(), s.marketplace.clone(), &msg, &[]).unwrap();

    assert_eq!(s.owner_of(&nft, "1"), s.seller.to_string());
    let res: ListingResponse = s
        .app
        .wrap()
        .query_wasm_smart(
            s.marketplace.clone(),
            &nft_marketplace::msg::QueryMsg::Listing {
                collection: nft.to_string(),
                token_id: "1".into(),
            },
        )
        .unwrap();
    assert!(res.listing.is_none());
}

#[test]
fn only_seller_can_cancel() {
    let mut s = setup();
    let nft = s.nft.clone();
    s.mint(&nft, "1");
    s.list(&nft, "1", PRICE).unwrap();

    let msg = ExecuteMsg::CancelListing {
        collection: nft.to_string(),
        token_id: "1".into(),
    };
    let err: ContractError = s
        .app
        .execute_contract(s.buyer.clone(), s.marketplace.clone(), &msg, &[])
        .unwrap_err()
        .downcast()
        .unwrap();
    assert_eq!(err, ContractError::Unauthorized);
}

#[test]
fn buy_with_wrong_amount_fails() {
    let mut s = setup();
    let nft = s.nft.clone();
    s.mint(&nft, "1");
    s.list(&nft, "1", PRICE).unwrap();

    let err: ContractError = s.buy(&s.buyer.clone(), &nft, "1", PRICE - 500).unwrap_err().downcast().unwrap();
    assert_eq!(
        err,
        ContractError::WrongAmount {
            sent: Uint128::new(500),
            expected: Uint128::new(PRICE)
        }
    );
}

#[test]
fn buy_unlisted_token_fails() {
    let mut s = setup();
    let nft = s.nft.clone();
    let err: ContractError = s.buy(&s.buyer.clone(), &nft, "404", PRICE).unwrap_err().downcast().unwrap();
    assert_eq!(
        err,
        ContractError::NotListed {
            collection: nft.to_string(),
            token_id: "404".into()
        }
    );
}

#[test]
fn zero_price_listing_is_rejected() {
    let mut s = setup();
    let nft = s.nft.clone();
    s.mint(&nft, "1");
    let err: ContractError = s.list(&nft, "1", 0).unwrap_err().downcast().unwrap();
    assert_eq!(err, ContractError::ZeroPrice);
}

#[test]
fn update_config_is_owner_only() {
    let mut s = setup();
    let msg = ExecuteMsg::UpdateConfig {
        platform_fee_bps: Some(100),
        fee_recipient: None,
    };

    let err: ContractError = s
        .app
        .execute_contract(s.buyer.clone(), s.marketplace.clone(), &msg, &[])
        .unwrap_err()
        .downcast()
        .unwrap();
    assert!(matches!(err, ContractError::Ownership(_)));

    s.app.execute_contract(s.owner.clone(), s.marketplace.clone(), &msg, &[]).unwrap();
    let config: Config = s
        .app
        .wrap()
        .query_wasm_smart(s.marketplace.clone(), &nft_marketplace::msg::QueryMsg::Config {})
        .unwrap();
    assert_eq!(config.platform_fee_bps, 100);
}

#[test]
fn fee_above_cap_is_rejected_on_update() {
    let mut s = setup();
    let msg = ExecuteMsg::UpdateConfig {
        platform_fee_bps: Some(2_000),
        fee_recipient: None,
    };
    let err: ContractError = s
        .app
        .execute_contract(s.owner.clone(), s.marketplace.clone(), &msg, &[])
        .unwrap_err()
        .downcast()
        .unwrap();
    assert_eq!(
        err,
        ContractError::FeeTooHigh {
            bps: 2_000,
            max: nft_marketplace::state::MAX_FEE_BPS
        }
    );
}

#[test]
fn lists_can_be_queried_by_seller() {
    let mut s = setup();
    let nft = s.nft.clone();
    s.mint(&nft, "1");
    s.mint(&nft, "2");
    s.list(&nft, "1", PRICE).unwrap();
    s.list(&nft, "2", PRICE).unwrap();

    let res: ListingsResponse = s
        .app
        .wrap()
        .query_wasm_smart(
            s.marketplace.clone(),
            &nft_marketplace::msg::QueryMsg::ListingsBySeller {
                seller: s.seller.to_string(),
                start_after: None,
                limit: None,
            },
        )
        .unwrap();
    assert_eq!(res.listings.len(), 2);
    assert!(res.listings.iter().all(|l| l.seller == s.seller));
}
