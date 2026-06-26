use cosmwasm_schema::{cw_serde, QueryResponses};
use cosmwasm_std::{Coin, Uint128};
use cw721::receiver::Cw721ReceiveMsg;

use crate::state::Listing;

#[cw_serde]
pub struct InstantiateMsg {
    /// Defaults to the instantiator if omitted.
    pub owner: Option<String>,
    pub platform_fee_bps: u64,
    pub fee_recipient: String,
}

/// Payload a seller attaches to a cw721 `SendNft` to list the token.
#[cw_serde]
pub struct ListNft {
    pub price: Coin,
}

#[cw_ownable::cw_ownable_execute]
#[cw_serde]
pub enum ExecuteMsg {
    /// cw721 receive hook. A seller lists by sending the NFT here with a
    /// `ListNft` payload; the marketplace takes custody until sale or cancel.
    ReceiveNft(Cw721ReceiveMsg),
    /// Buy a listed token. The exact price must be sent as funds.
    Buy { collection: String, token_id: String },
    /// Cancel a listing and return the token to the seller.
    CancelListing { collection: String, token_id: String },
    /// Owner-only: update fee configuration.
    UpdateConfig {
        platform_fee_bps: Option<u64>,
        fee_recipient: Option<String>,
    },
}

#[cw_ownable::cw_ownable_query]
#[cw_serde]
#[derive(QueryResponses)]
pub enum QueryMsg {
    #[returns(crate::state::Config)]
    Config {},
    #[returns(ListingResponse)]
    Listing { collection: String, token_id: String },
    #[returns(ListingsResponse)]
    Listings {
        start_after: Option<(String, String)>,
        limit: Option<u32>,
    },
    #[returns(ListingsResponse)]
    ListingsBySeller {
        seller: String,
        start_after: Option<(String, String)>,
        limit: Option<u32>,
    },
}

#[cw_serde]
pub struct MigrateMsg {}

#[cw_serde]
pub struct ListingResponse {
    pub listing: Option<Listing>,
}

#[cw_serde]
pub struct ListingsResponse {
    pub listings: Vec<Listing>,
}

/// Breakdown of where a sale's funds go. Returned in the buy event.
#[cw_serde]
pub struct Payout {
    pub seller: Uint128,
    pub royalty: Uint128,
    pub platform_fee: Uint128,
}
