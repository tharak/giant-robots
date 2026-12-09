// A small entity-component-system store. An entity is a number. A component is a
// plain object kept under its name, and a resource is a named singleton. Queries
// return entity ids in creation order, so every system sees entities in the same order.

export class World {
  constructor() {
    this.nextId = 1;
    /** name -> Map(entity -> component value) */
    this.components = new Map();
    this.resources = new Map();
  }

  /** Creates an entity with the given components, e.g. { HexPos: {hex}, Owner: {owner: null, base: null} }. */
  spawn(parts = {}) {
    const id = this.nextId++;
    for (const [name, value] of Object.entries(parts)) {
      this.insert(id, name, value);
    }
    return id;
  }

  despawn(id) {
    for (const store of this.components.values()) store.delete(id);
  }

  insert(id, name, value) {
    if (!this.components.has(name)) this.components.set(name, new Map());
    this.components.get(name).set(id, value);
  }

  remove(id, name) {
    this.components.get(name)?.delete(id);
  }

  has(id, name) {
    return this.components.get(name)?.has(id) ?? false;
  }

  /** The component `name` of entity `id`, or undefined. Mutate the returned object to change it. */
  get(id, name) {
    return this.components.get(name)?.get(id);
  }

  /** Ids of every entity holding all the named components, in creation order. */
  query(...names) {
    const stores = names.map((n) => this.components.get(n) ?? new Map());
    if (stores.some((s) => s.size === 0)) return [];
    const smallest = stores.reduce((a, b) => (a.size <= b.size ? a : b));
    const ids = [];
    for (const id of smallest.keys()) {
      if (stores.every((s) => s.has(id))) ids.push(id);
    }
    return ids.sort((a, b) => a - b);
  }

  resource(name) {
    return this.resources.get(name);
  }

  setResource(name, value) {
    this.resources.set(name, value);
  }
}
