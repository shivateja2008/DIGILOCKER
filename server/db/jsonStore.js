const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const DATA_DIR = path.join(__dirname, '..', 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

class Collection {
  constructor(name) {
    this.name = name;
    this.filePath = path.join(DATA_DIR, `${name}.json`);
    this.data = [];
    this.load();
  }

  load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        this.data = JSON.parse(raw);
      } else {
        this.data = [];
        this.save();
      }
    } catch (err) {
      console.error(`[DB] Error loading collection ${this.name}:`, err.message);
      this.data = [];
    }
  }

  save() {
    try {
      const tempPath = `${this.filePath}.tmp.${Date.now()}.${Math.random().toString(36).slice(2, 8)}`;
      fs.writeFileSync(tempPath, JSON.stringify(this.data, null, 2), 'utf8');
      fs.renameSync(tempPath, this.filePath);
    } catch (err) {
      console.error(`[DB] Error saving collection ${this.name}:`, err.message);
    }
  }

  _match(item, query = {}) {
    for (const key of Object.keys(query)) {
      const qVal = query[key];
      const iVal = item[key];

      if (qVal && typeof qVal === 'object' && !Array.isArray(qVal) && !(qVal instanceof RegExp)) {
        if ('$ne' in qVal && iVal === qVal.$ne) return false;
        if ('$in' in qVal && Array.isArray(qVal.$in) && !qVal.$in.includes(iVal)) return false;
        if ('$nin' in qVal && Array.isArray(qVal.$nin) && qVal.$nin.includes(iVal)) return false;
        if ('$gt' in qVal && !(iVal > qVal.$gt)) return false;
        if ('$gte' in qVal && !(iVal >= qVal.$gte)) return false;
        if ('$lt' in qVal && !(iVal < qVal.$lt)) return false;
        if ('$lte' in qVal && !(iVal <= qVal.$lte)) return false;
        if ('$exists' in qVal) {
          const exists = iVal !== undefined && iVal !== null;
          if (qVal.$exists !== exists) return false;
        }
      } else if (qVal instanceof RegExp) {
        if (!qVal.test(String(iVal || ''))) return false;
      } else {
        if (iVal !== qVal) return false;
      }
    }
    return true;
  }

  async find(query = {}) {
    const results = this.data.filter(item => this._match(item, query));
    return results.map(item => ({ ...item }));
  }

  async findOne(query = {}) {
    const item = this.data.find(item => this._match(item, query));
    return item ? { ...item } : null;
  }

  async findById(id) {
    return this.findOne({ _id: id });
  }

  async create(doc) {
    const now = new Date().toISOString();
    const newDoc = {
      _id: doc._id || uuidv4(),
      ...doc,
      createdAt: doc.createdAt || now,
      updatedAt: now
    };
    this.data.push(newDoc);
    this.save();
    return { ...newDoc };
  }

  async findByIdAndUpdate(id, update, options = {}) {
    const index = this.data.findIndex(item => item._id === id);
    if (index === -1) return null;

    const current = this.data[index];
    let updated;

    if (update.$set) {
      updated = { ...current, ...update.$set, updatedAt: new Date().toISOString() };
    } else {
      updated = { ...current, ...update, updatedAt: new Date().toISOString() };
    }

    this.data[index] = updated;
    this.save();
    return options.new !== false ? { ...updated } : { ...current };
  }

  async updateOne(query, update) {
    const item = this.data.find(item => this._match(item, query));
    if (!item) return { matchedCount: 0, modifiedCount: 0 };
    await this.findByIdAndUpdate(item._id, update);
    return { matchedCount: 1, modifiedCount: 1 };
  }

  async updateMany(query, update) {
    let count = 0;
    const now = new Date().toISOString();
    this.data.forEach((item, index) => {
      if (this._match(item, query)) {
        if (update.$set) {
          this.data[index] = { ...item, ...update.$set, updatedAt: now };
        } else {
          this.data[index] = { ...item, ...update, updatedAt: now };
        }
        count++;
      }
    });
    if (count > 0) this.save();
    return { matchedCount: count, modifiedCount: count };
  }

  async findByIdAndDelete(id) {
    const index = this.data.findIndex(item => item._id === id);
    if (index === -1) return null;
    const [removed] = this.data.splice(index, 1);
    this.save();
    return removed;
  }

  async deleteOne(query) {
    const index = this.data.findIndex(item => this._match(item, query));
    if (index === -1) return { deletedCount: 0 };
    this.data.splice(index, 1);
    this.save();
    return { deletedCount: 1 };
  }

  async deleteMany(query) {
    const beforeCount = this.data.length;
    this.data = this.data.filter(item => !this._match(item, query));
    const deletedCount = beforeCount - this.data.length;
    if (deletedCount > 0) this.save();
    return { deletedCount };
  }

  async countDocuments(query = {}) {
    return this.data.filter(item => this._match(item, query)).length;
  }
}

const collections = {};

function getCollection(name) {
  if (!collections[name]) {
    collections[name] = new Collection(name);
  }
  return collections[name];
}

module.exports = {
  getCollection
};
