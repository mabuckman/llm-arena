import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const tests = sqliteTable("tests", {
  id: text("id").primaryKey(),
  sessionId: text("session_id").notNull(),
  totalRounds: integer("total_rounds").notNull(),
  currentRound: integer("current_round").notNull().default(1),
  status: text("status", { enum: ["in_progress", "completed"] })
    .notNull()
    .default("in_progress"),
  createdAt: text("created_at").notNull(),
  completedAt: text("completed_at"),
});

export const rounds = sqliteTable(
  "rounds",
  {
    id: text("id").primaryKey(),
    testId: text("test_id")
      .notNull()
      .references(() => tests.id, { onDelete: "cascade" }),
    roundNumber: integer("round_number").notNull(),
    status: text("status", {
      enum: ["generating", "ready", "voted", "error"],
    })
      .notNull()
      .default("generating"),
    prompt: text("prompt").notNull(),
    slotAModelKey: text("slot_a_model_key").notNull(),
    slotBModelKey: text("slot_b_model_key").notNull(),
    slotAResponse: text("slot_a_response"),
    slotBResponse: text("slot_b_response"),
    selectedSide: text("selected_side", { enum: ["A", "B", "tie"] }),
    strength: integer("strength"),
    selectedModelKey: text("selected_model_key"),
    errorMessage: text("error_message"),
    createdAt: text("created_at").notNull(),
    votedAt: text("voted_at"),
  },
  (table) => [uniqueIndex("rounds_test_round_idx").on(table.testId, table.roundNumber)],
);

export type TestRecord = typeof tests.$inferSelect;
export type RoundRecord = typeof rounds.$inferSelect;
