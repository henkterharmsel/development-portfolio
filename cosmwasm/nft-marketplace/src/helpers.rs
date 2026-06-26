use cosmwasm_schema::cw_serde;
use cosmwasm_std::{Addr, Decimal, Deps, Uint128};

use crate::error::ContractError;
use crate::msg::Payout;
use crate::state::MAX_FEE_BPS;

const BPS_DENOMINATOR: u128 = 10_000;

pub fn validate_fee(bps: u64) -> Result<(), ContractError> {
    if bps > MAX_FEE_BPS {
        return Err(ContractError::FeeTooHigh { bps, max: MAX_FEE_BPS });
    }
    Ok(())
}

// Minimal mirror of the cw721 0.22 collection-info query and the fields we read
// from its response. Speaking the interface directly, rather than depending on a
// specific NFT implementation, keeps the marketplace compatible with any cw721.
#[cw_serde]
enum CollectionQuery {
    GetCollectionInfoAndExtension {},
}

#[cw_serde]
struct CollectionInfo {
    extension: Option<CollectionExtension>,
}

#[cw_serde]
struct CollectionExtension {
    royalty_info: Option<RoyaltyInfo>,
}

#[cw_serde]
struct RoyaltyInfo {
    payment_address: String,
    share: Decimal,
}

/// Query a collection's royalty for a sale. cw721 royalties are collection-level:
/// a `share` of the sale price paid to a fixed address. Returns nothing if the
/// collection has no royalty, the share is not a valid fraction, the amount
/// rounds to zero, or the payee address is invalid. The collection is untrusted,
/// so a bogus royalty must fail closed here and never block a sale.
pub fn query_royalty(deps: Deps, collection: &Addr, sale_price: Uint128) -> Option<(Addr, Uint128)> {
    let info: CollectionInfo = deps
        .querier
        .query_wasm_smart(collection, &CollectionQuery::GetCollectionInfoAndExtension {})
        .ok()?;
    let royalty = info.extension?.royalty_info?;
    // A share above 100% is not a valid royalty. Ignore it rather than let a
    // malicious collection block sales: with share <= 1, `sale_price * share`
    // cannot exceed the price, so the multiply below cannot overflow and panic.
    if royalty.share > Decimal::one() {
        return None;
    }
    let amount = sale_price.mul_floor(royalty.share);
    if amount.is_zero() {
        return None;
    }
    deps.api.addr_validate(&royalty.payment_address).ok().map(|addr| (addr, amount))
}

/// Split a sale price into platform fee, royalty and seller proceeds. Rounds the
/// fee down. Fails if fee and royalty together exceed the price.
pub fn compute_payout(price: Uint128, platform_fee_bps: u64, royalty: Uint128) -> Result<Payout, ContractError> {
    let platform_fee = price.multiply_ratio(platform_fee_bps as u128, BPS_DENOMINATOR);
    let deducted = platform_fee.checked_add(royalty)?;
    let seller = price
        .checked_sub(deducted)
        .map_err(|_| ContractError::FeesExceedPrice { deducted, price })?;
    Ok(Payout {
        seller,
        royalty,
        platform_fee,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use cosmwasm_std::testing::mock_dependencies;
    use cosmwasm_std::{to_json_binary, ContractResult, SystemResult, WasmQuery};

    // Mirror of the collection-info response shape, used to drive the querier.
    #[cw_serde]
    struct Resp {
        extension: Option<Ext>,
    }
    #[cw_serde]
    struct Ext {
        royalty_info: Option<Roy>,
    }
    #[cw_serde]
    struct Roy {
        payment_address: String,
        share: Decimal,
    }

    fn with_royalty(royalty: Option<Roy>) -> impl Fn(&WasmQuery) -> SystemResult<ContractResult<cosmwasm_std::Binary>> {
        let resp = Resp {
            extension: Some(Ext { royalty_info: royalty }),
        };
        move |query| match query {
            WasmQuery::Smart { .. } => SystemResult::Ok(ContractResult::Ok(to_json_binary(&resp).unwrap())),
            _ => SystemResult::Err(cosmwasm_std::SystemError::UnsupportedRequest { kind: "smart only".into() }),
        }
    }

    fn roy(payee: &str, share: &str) -> Roy {
        Roy {
            payment_address: payee.to_string(),
            share: share.parse().unwrap(),
        }
    }

    #[test]
    fn reads_a_normal_royalty() {
        let mut deps = mock_dependencies();
        let creator = deps.api.addr_make("creator");
        deps.querier.update_wasm(with_royalty(Some(roy(creator.as_str(), "0.05"))));
        let got = query_royalty(deps.as_ref(), &Addr::unchecked("collection"), Uint128::new(1_000));
        assert_eq!(got, Some((creator, Uint128::new(50))));
    }

    #[test]
    fn no_royalty_info_yields_none() {
        let mut deps = mock_dependencies();
        deps.querier.update_wasm(with_royalty(None));
        assert!(query_royalty(deps.as_ref(), &Addr::unchecked("collection"), Uint128::new(1_000)).is_none());
    }

    #[test]
    fn share_above_one_is_ignored_and_does_not_panic() {
        // A malicious collection reporting a 200% royalty must not block the sale.
        // Before the guard this overflowed `mul_floor` and panicked the buy.
        let mut deps = mock_dependencies();
        let payee = deps.api.addr_make("payee");
        deps.querier.update_wasm(with_royalty(Some(roy(payee.as_str(), "2"))));
        assert!(query_royalty(deps.as_ref(), &Addr::unchecked("collection"), Uint128::new(1_000)).is_none());
    }

    #[test]
    fn payout_splits_exactly_and_fails_closed() {
        // price = royalty + fee + seller, with the fee rounding down to the seller.
        let p = compute_payout(Uint128::new(1_000), 250, Uint128::new(50)).unwrap();
        assert_eq!(p.platform_fee, Uint128::new(25));
        assert_eq!(p.royalty, Uint128::new(50));
        assert_eq!(p.seller, Uint128::new(925));
        assert_eq!(p.seller + p.royalty + p.platform_fee, Uint128::new(1_000));

        // Fee plus royalty over the price reverts rather than overpaying.
        let err = compute_payout(Uint128::new(1_000), 250, Uint128::new(990)).unwrap_err();
        assert!(matches!(err, ContractError::FeesExceedPrice { .. }));
    }
}
