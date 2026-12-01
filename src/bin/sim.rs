//! Headless balance run: plays AI-vs-AI skirmishes and reports the results.
//!
//! `cargo run --release --bin sim -- 300`

use giant_robots::sim::{self, Outcome, scenario};

fn main() {
    let games: u32 = std::env::args().nth(1).and_then(|s| s.parse().ok()).unwrap_or(200);
    let mut wins = [0u32; 3];
    let (mut lost, mut draws) = (0u32, 0u32);
    let (mut rounds, mut wrecks, mut deaths, mut captures, mut bandits) = (0u32, 0usize, 0usize, 0usize, 0usize);
    for seed in 1..=games {
        let mut world = scenario::skirmish(seed);
        let report = sim::play_out(&mut world);
        match report.outcome {
            Outcome::Won(f) => wins[f as usize] += 1,
            Outcome::Lost => lost += 1,
            Outcome::Draw => draws += 1,
            Outcome::Ongoing => unreachable!("play_out only returns once the game is decided"),
        }
        rounds += report.rounds;
        wrecks += report.robots_destroyed;
        deaths += report.pilots_killed;
        captures += report.captures;
        bandits += report.bandits_made;
    }
    let pct = |n: u32| 100.0 * n as f32 / games as f32;
    let avg = |n: usize| n as f32 / games as f32;
    println!("games: {games}");
    println!("player (0) wins: {} ({:.0}%)", wins[0], pct(wins[0]));
    println!("rival 1 wins:    {} ({:.0}%)", wins[1], pct(wins[1]));
    println!("rival 2 wins:    {} ({:.0}%)", wins[2], pct(wins[2]));
    println!("player lost:     {} ({:.0}%)", lost, pct(lost));
    println!("draws:           {} ({:.0}%)", draws, pct(draws));
    println!("avg rounds: {:.1}", rounds as f32 / games as f32);
    println!("avg robots wrecked: {:.1}, pilots killed: {:.1}", avg(wrecks), avg(deaths));
    println!("avg captures: {:.1}, bandits made: {:.1}", avg(captures), avg(bandits));
}
