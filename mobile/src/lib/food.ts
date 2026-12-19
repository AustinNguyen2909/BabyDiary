// First foods: stores what the parent typed. No allergen list, no advice. Oldest first, like a list of firsts.
export type Food = { id: string; baby_id: string; name: string; first_date: string; reaction: boolean; note: string | null };
type FoodRow = Omit<Food, "reaction"> & { reaction: number };

type P = (string | number | null)[];
type Db = {
  runAsync(sql: string, ...params: P): Promise<unknown>;
  getAllAsync<T>(sql: string, ...params: P): Promise<T[]>;
  getFirstAsync<T>(sql: string, ...params: P): Promise<T | null>;
};

const fromRow = (r: FoodRow): Food => ({ ...r, reaction: r.reaction === 1 });

export const addFood = (db: Db, f: Food) =>
  db.runAsync("INSERT INTO food (id, baby_id, name, first_date, reaction, note) VALUES (?, ?, ?, ?, ?, ?)", f.id, f.baby_id, f.name, f.first_date, f.reaction ? 1 : 0, f.note);

export const updateFood = (db: Db, f: Food) =>
  db.runAsync("UPDATE food SET name = ?, first_date = ?, reaction = ?, note = ? WHERE id = ? AND baby_id = ?", f.name, f.first_date, f.reaction ? 1 : 0, f.note, f.id, f.baby_id);

export const deleteFood = (db: Db, id: string) => db.runAsync("DELETE FROM food WHERE id = ?", id);

export const getFood = (db: Db, id: string) => db.getFirstAsync<FoodRow>("SELECT * FROM food WHERE id = ?", id).then((r) => (r ? fromRow(r) : null));

/** Oldest first, ties in the order they were added. */
export const listFood = (db: Db, babyId: string, onlyReaction = false) =>
  db
    .getAllAsync<FoodRow>(`SELECT * FROM food WHERE baby_id = ?${onlyReaction ? " AND reaction = 1" : ""} ORDER BY first_date, rowid`, babyId)
    .then((rows) => rows.map(fromRow));
