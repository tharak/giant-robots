//! Unit tiers. The four robots form a ladder: each is stronger, costs more to
//! buy and far more to keep than the one before, and two of one merge into the
//! next. The castle is a fixed building: it never moves or merges, and defends
//! like a pikeman.
//!
//! Prices and upkeep are placeholders to tune. The strengths follow the help
//! pages: a town defends like a villager, and the hero is the strongest unit.

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum Tier {
    Villager,
    Pikeman,
    Knight,
    Hero,
    Castle,
}

impl Tier {
    /// Every tier, in the order of the buy keys 1 to 5.
    pub const ALL: [Tier; 5] = [Tier::Villager, Tier::Pikeman, Tier::Knight, Tier::Hero, Tier::Castle];

    /// The robot ladder, weakest first. Units merge up this ladder.
    pub const LADDER: [Tier; 4] = [Tier::Villager, Tier::Pikeman, Tier::Knight, Tier::Hero];

    /// A fixed building: it stays on the tile it was bought on.
    pub fn is_fixed(self) -> bool {
        self == Tier::Castle
    }

    pub fn name(self) -> &'static str {
        match self {
            Tier::Villager => "Villager",
            Tier::Pikeman => "Pikeman",
            Tier::Knight => "Knight",
            Tier::Hero => "Hero",
            Tier::Castle => "Castle",
        }
    }

    /// Coins to buy one unit.
    pub fn price(self) -> i32 {
        [10, 20, 40, 80, 20][self as usize]
    }

    /// Coins a unit costs its province every turn.
    pub fn upkeep(self) -> i32 {
        [2, 6, 18, 54, 2][self as usize]
    }

    /// How strongly the unit defends and attacks.
    pub fn strength(self) -> i32 {
        match self {
            Tier::Villager => 1,
            Tier::Pikeman | Tier::Castle => 2,
            Tier::Knight => 3,
            Tier::Hero => 4,
        }
    }

    /// The tier two of this one merge into, if any. A hero is the top tier, and castles never merge.
    pub fn next(self) -> Option<Tier> {
        match self {
            Tier::Villager => Some(Tier::Pikeman),
            Tier::Pikeman => Some(Tier::Knight),
            Tier::Knight => Some(Tier::Hero),
            Tier::Hero | Tier::Castle => None,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_tier_is_stronger_and_costlier_than_the_last() {
        for pair in Tier::LADDER.windows(2) {
            assert!(pair[1].strength() > pair[0].strength());
            assert!(pair[1].price() > pair[0].price());
            assert!(pair[1].upkeep() > pair[0].upkeep());
        }
    }

    #[test]
    fn a_castle_is_fixed_and_never_merges() {
        assert!(Tier::Castle.is_fixed());
        assert!(!Tier::Hero.is_fixed());
        assert_eq!(Tier::Castle.next(), None);
        assert_eq!(Tier::Castle.strength(), Tier::Pikeman.strength());
        assert_eq!((Tier::Castle.price(), Tier::Castle.upkeep()), (20, 2));
    }

    #[test]
    fn merging_stops_at_the_hero() {
        assert_eq!(Tier::Villager.next(), Some(Tier::Pikeman));
        assert_eq!(Tier::Knight.next(), Some(Tier::Hero));
        assert_eq!(Tier::Hero.next(), None);
    }
}
