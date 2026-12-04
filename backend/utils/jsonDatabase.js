const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');

/**
 * JsonDatabase - A bulletproof local JSON file database utility.
 *
 * Features:
 *  - Auto-creates data files with empty arrays if missing.
 *  - Gracefully handles JSON parse errors (resets to []).
 *  - Uses a per-file promise queue to prevent write corruption.
 */
class JsonDatabase {
  constructor(filePath) {
    this.filePath = path.resolve(filePath);
    this._writeQueue = Promise.resolve(); // serialises all writes
  }

  // ── Read ──────────────────────────────────────────────────────────────
  async read() {
    try {
      // Ensure the directory exists
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        await fsp.mkdir(dir, { recursive: true });
      }

      // If file doesn't exist, create it with an empty array
      if (!fs.existsSync(this.filePath)) {
        await fsp.writeFile(this.filePath, '[]', 'utf-8');
        return [];
      }

      const raw = await fsp.readFile(this.filePath, 'utf-8');

      // Handle empty files
      if (!raw.trim()) {
        return [];
      }

      const data = JSON.parse(raw);

      // Ensure we always return an array
      if (!Array.isArray(data)) {
        console.warn(`[JsonDatabase] ${this.filePath} did not contain an array. Resetting.`);
        await this._atomicWrite([]);
        return [];
      }

      return data;
    } catch (err) {
      if (err instanceof SyntaxError) {
        // Corrupted JSON – reset gracefully
        console.error(`[JsonDatabase] Corrupt JSON in ${this.filePath}. Resetting to [].`);
        await this._atomicWrite([]);
        return [];
      }
      throw err;
    }
  }

  // ── Write (queued) ────────────────────────────────────────────────────
  async write(data) {
    // Chain onto the queue so writes never overlap
    this._writeQueue = this._writeQueue.then(() => this._atomicWrite(data));
    return this._writeQueue;
  }

  // ── Atomic write via temp file ────────────────────────────────────────
  async _atomicWrite(data) {
    const tmp = this.filePath + '.tmp';
    const json = JSON.stringify(data, null, 2);
    await fsp.writeFile(tmp, json, 'utf-8');
    await fsp.rename(tmp, this.filePath); // atomic on same volume
  }

  // ── Convenience helpers ───────────────────────────────────────────────

  /** Append one item and return it. */
  async add(item) {
    const data = await this.read();
    data.push(item);
    await this.write(data);
    return item;
  }

  /** Find a single item by predicate. */
  async findOne(predicate) {
    const data = await this.read();
    return data.find(predicate) || null;
  }

  /** Update items matching predicate with updateFn and persist. */
  async update(predicate, updateFn) {
    const data = await this.read();
    let updated = null;

    for (let i = 0; i < data.length; i++) {
      if (predicate(data[i])) {
        data[i] = updateFn(data[i]);
        updated = data[i];
        break; // update first match only
      }
    }

    if (updated) {
      await this.write(data);
    }
    return updated;
  }

  /** Reset file to an empty array. */
  async reset() {
    await this.write([]);
  }
}

module.exports = JsonDatabase;
