//! Headless balance run: plays AI vs AI skirmishes and reports the results.
//!
//! `cargo run --release --bin sim -- 500`

use giant_robots::sim::{self, Outcome, scenario};

fn main() {
    let games: u32 = std::env::args().nth(1).and_then(|s| s.parse().ok()).unwrap_or(200);
    let (mut wins, mut draws, mut rounds, mut wrecks, mut deaths) = ([0u32; 2], 0u32, 0u32, 0usize, 0usize);
    for seed in 1..=games {
        let mut world = scenario::skirmish(seed);
        let report = sim::play_out(&mut world);
        match report.outcome {
            Outcome::Won(side) => wins[side as usize] += 1,
            Outcome::Draw => draws += 1,
            Outcome::Ongoing => unreachable!("play_out only returns once the battle is decided"),
        }
        rounds += report.rounds;
        wrecks += report.robots_destroyed;
        deaths += report.pilots_killed;
    }
    let pct = |n: u32| 100.0 * n as f32 / games as f32;
    println!("games: {games}");
    println!("side 0 (player): {} wins ({:.0}%)", wins[0], pct(wins[0]));
    println!("side 1 (enemy):  {} wins ({:.0}%)", wins[1], pct(wins[1]));
    println!("draws: {draws} ({:.0}%)", pct(draws));
    println!("avg rounds: {:.1}", rounds as f32 / games as f32);
    println!("avg robots wrecked: {:.1}, pilots killed: {:.1}", wrecks as f32 / games as f32, deaths as f32 / games as f32);
}
