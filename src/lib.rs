//! Giant Robots: a hex tactics game where a robot is its parts. Damage to a
//! leg slows it, a lost head blinds the cockpit cameras, and pilots can die.
//!
//! Layout mirrors `space-game`: pure modules (`voronoi`, `hex`, `mapgen`)
//! and a headless ECS simulation (`sim`) with no rendering or input.

pub mod game;
pub mod hex;
pub mod mapgen;

pub mod voronoi;
pub mod sim;
