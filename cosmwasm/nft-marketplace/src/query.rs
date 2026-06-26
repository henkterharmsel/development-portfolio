use cosmwasm_std::{Addr, Deps, Order, StdResult};
use cw_storage_plus::Bound;

use crate::msg::{ListingResponse, ListingsResponse};
use crate::state::{listing_key, listings, Listing, ListingKey, CONFIG};

const DEFAULT_LIMIT: u32 = 30;
const MAX_LIMIT: u32 = 100;

pub fn query_config(deps: Deps) -> StdResult<crate::state::Config> {
    CONFIG.load(deps.storage)
}

pub fn query_listing(deps: Deps, collection: String, token_id: String) -> StdResult<ListingResponse> {
    let collection = deps.api.addr_validate(&collection)?;
    let listing = listings().may_load(deps.storage, listing_key(&collection, &token_id))?;
    Ok(ListingResponse { listing })
}

pub fn query_listings(deps: Deps, start_after: Option<(String, String)>, limit: Option<u32>) -> StdResult<ListingsResponse> {
    let limit = limit.unwrap_or(DEFAULT_LIMIT).min(MAX_LIMIT) as usize;
    let start = start_bound(deps, start_after)?;
    let found: StdResult<Vec<Listing>> = listings()
        .range(deps.storage, start, None, Order::Ascending)
        .take(limit)
        .map(|item| item.map(|(_, listing)| listing))
        .collect();
    Ok(ListingsResponse { listings: found? })
}

pub fn query_listings_by_seller(
    deps: Deps,
    seller: String,
    start_after: Option<(String, String)>,
    limit: Option<u32>,
) -> StdResult<ListingsResponse> {
    let seller = deps.api.addr_validate(&seller)?;
    let limit = limit.unwrap_or(DEFAULT_LIMIT).min(MAX_LIMIT) as usize;
    let start = start_bound(deps, start_after)?;
    let found: StdResult<Vec<Listing>> = listings()
        .idx
        .seller
        .prefix(seller)
        .range(deps.storage, start, None, Order::Ascending)
        .take(limit)
        .map(|item| item.map(|(_, listing)| listing))
        .collect();
    Ok(ListingsResponse { listings: found? })
}

fn start_bound(deps: Deps, start_after: Option<(String, String)>) -> StdResult<Option<Bound<'static, ListingKey>>> {
    start_after
        .map(|(collection, token_id)| {
            let collection: Addr = deps.api.addr_validate(&collection)?;
            Ok(Bound::exclusive((collection, token_id)))
        })
        .transpose()
}
