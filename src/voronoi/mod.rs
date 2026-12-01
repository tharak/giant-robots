//! Voronoi toolkit ported from `space-game/src/voronoi` (itself after the
//! gamegeniuslab tutorial): seeded sites, nearest-site metrics, owner maps,
//! Lloyd relaxation, Delaunay cells and biome islands.
//!
//! Pure functions over plain data (no ECS), so tests and the map generator
//! call the same code. Only the parts the tactics map needs are ported.

pub mod biomes;
pub mod delaunay;
pub mod grid;
pub mod metric;
pub mod relax;
pub mod rng;
pub mod sites;

pub use bevy::math::Vec2;
