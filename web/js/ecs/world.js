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

  /**
   * A deep copy: the same entities, components and resources, none shared, so changing the copy
   * leaves this world as it was. A value with a clone() method (a random generator) copies itself;
   * a function (a test's stand-in) is shared, and so are the components and resources named in `shared`: those the copy only reads.
   */
  clone(shared = []) {
    const copy = new World();
    copy.nextId = this.nextId;
    for (const [name, store] of this.components) {
      copy.components.set(name, shared.includes(name) ? new Map(store) : new Map([...store].map(([id, value]) => [id, copyValue(value)])));
    }
    for (const [name, value] of this.resources) copy.resources.set(name, shared.includes(name) ? value : copyValue(value));
    return copy;
  }

  resource(name) {
    return this.resources.get(name);
  }

  setResource(name, value) {
    this.resources.set(name, value);
  }
}

function copyValue(value) {
  if (value === null || typeof value !== 'object') return value;
  if (typeof value.clone === 'function') return value.clone();
  if (Object.values(value).some((v) => typeof v === 'function')) return value;
  return structuredClone(value);
}
