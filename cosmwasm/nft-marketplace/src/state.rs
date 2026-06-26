use cosmwasm_schema::cw_serde;
use cosmwasm_std::{Addr, Coin, StdResult, Storage};
use cw_storage_plus::{Index, IndexList, IndexedMap, Item, MultiIndex};

/// The cw721 contract address of a collection.
pub type Collection = Addr;
/// A token within a collection.
pub type TokenId = String;
/// Primary key for a listing: the collection and the token within it.
pub type ListingKey = (Collection, TokenId);

pub const MAX_FEE_BPS: u64 = 1_000; // 10%

#[cw_serde]
pub struct Config {
    pub platform_fee_bps: u64,
    pub fee_recipient: Addr,
}

impl Config {
    pub fn save(&self, storage: &mut dyn Storage) -> StdResult<()> {
        CONFIG.save(storage, self)
    }
}

pub const CONFIG: Item<Config> = Item::new("config");

#[cw_serde]
pub struct Listing {
    pub collection: Collection,
    pub token_id: TokenId,
    pub seller: Addr,
    pub price: Coin,
}

pub struct ListingIndexes<'a> {
    /// All listings for a seller, so an account can find what it has on sale.
    pub seller: MultiIndex<'a, Addr, Listing, ListingKey>,
}

impl IndexList<Listing> for ListingIndexes<'_> {
    fn get_indexes(&'_ self) -> Box<dyn Iterator<Item = &'_ dyn Index<Listing>> + '_> {
        let v: Vec<&dyn Index<Listing>> = vec![&self.seller];
        Box::new(v.into_iter())
    }
}

pub fn listings<'a>() -> IndexedMap<ListingKey, Listing, ListingIndexes<'a>> {
    let indexes = ListingIndexes {
        seller: MultiIndex::new(|_pk, listing| listing.seller.clone(), "listings", "listings__seller"),
    };
    IndexedMap::new("listings", indexes)
}

pub fn listing_key(collection: &Collection, token_id: &str) -> ListingKey {
    (collection.clone(), token_id.to_string())
}
