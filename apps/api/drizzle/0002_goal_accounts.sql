-- Goal accounts ("caixinhas"): new account type "goal" plus target amount, target date and priority.
-- SQLite cannot change a CHECK constraint in place, so the table is rebuilt.
-- Foreign keys are switched off around the migration by createDatabase (src/db/client.ts),
-- because PRAGMA foreign_keys has no effect inside the migration transaction.
CREATE TABLE `__new_account` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`person_id` integer,
	`active` integer DEFAULT true NOT NULL,
	`target_amount` integer,
	`target_date` text,
	`priority` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`person_id`) REFERENCES `person`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "account_type_check" CHECK("type" IN ('personal', 'joint', 'emergency_reserve', 'goal', 'long_term'))
);
--> statement-breakpoint
INSERT INTO `__new_account`("id", "name", "type", "person_id", "active") SELECT "id", "name", "type", "person_id", "active" FROM `account`;--> statement-breakpoint
DROP TABLE `account`;--> statement-breakpoint
ALTER TABLE `__new_account` RENAME TO `account`;
