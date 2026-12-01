//! Unit tiers. Each tier is stronger than the one before, costs more to buy and
//! far more to keep. Two units of one tier merge into the next.
//!
//! Prices and upkeep are placeholders to tune. The strengths follow the help
//! pages: a town defends like a villager, and the hero is the strongest unit.

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum Tier {
    Villager,
    Pikeman,
    Knight,
    Hero,
}

impl Tier {
    pub const ALL: [Tier; 4] = [Tier::Villager, Tier::Pikeman, Tier::Knight, Tier::Hero];

    pub fn name(self) -> &'static str {
        match self {
            Tier::Villager => "Villager",
            Tier::Pikeman => "Pikeman",
            Tier::Knight => "Knight",
            Tier::Hero => "Hero",
        }
    }

    /// Coins to buy one unit.
    pub fn price(self) -> i32 {
        [10, 20, 40, 80][self as usize]
    }

    /// Coins a unit costs its province every turn.
    pub fn upkeep(self) -> i32 {
        [2, 6, 18, 54][self as usize]
    }

    /// How strongly the unit defends and attacks.
    pub fn strength(self) -> i32 {
        self as i32 + 1
    }

    /// The tier two of this one merge into, if any. A hero is the top tier.
    pub fn next(self) -> Option<Tier> {
        Tier::ALL.get(self as usize + 1).copied()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_tier_is_stronger_and_costlier_than_the_last() {
        for pair in Tier::ALL.windows(2) {
            assert!(pair[1].strength() > pair[0].strength());
            assert!(pair[1].price() > pair[0].price());
            assert!(pair[1].upkeep() > pair[0].upkeep());
        }
    }

    #[test]
    fn merging_stops_at_the_hero() {
        assert_eq!(Tier::Villager.next(), Some(Tier::Pikeman));
        assert_eq!(Tier::Knight.next(), Some(Tier::Hero));
        assert_eq!(Tier::Hero.next(), None);
    }
}
