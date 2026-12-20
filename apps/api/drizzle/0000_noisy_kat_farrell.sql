CREATE TABLE `account` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`person_id` integer,
	`active` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`person_id`) REFERENCES `person`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "account_type_check" CHECK("account"."type" IN ('personal', 'joint', 'emergency_reserve', 'long_term'))
);
--> statement-breakpoint
CREATE TABLE `account_balance` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`account_id` integer NOT NULL,
	`date` text NOT NULL,
	`balance` integer NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `account`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `adjustment` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`target_month_id` integer NOT NULL,
	`source_expense_id` integer NOT NULL,
	`amount` integer NOT NULL,
	FOREIGN KEY (`target_month_id`) REFERENCES `month`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`source_expense_id`) REFERENCES `expense`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `category` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`group` text NOT NULL,
	`person_id` integer,
	`default_amount` integer DEFAULT 0 NOT NULL,
	`estimation_mode` text DEFAULT 'fixed' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`person_id`) REFERENCES `person`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "category_group_check" CHECK("category"."group" IN ('income', 'fixed_expense')),
	CONSTRAINT "category_estimation_mode_check" CHECK("category"."estimation_mode" IN ('fixed', 'three_month_average'))
);
--> statement-breakpoint
CREATE TABLE `distribution` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`month_id` integer NOT NULL,
	`date` text NOT NULL,
	`note` text,
	FOREIGN KEY (`month_id`) REFERENCES `month`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `distribution_item` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`distribution_id` integer NOT NULL,
	`account_id` integer NOT NULL,
	`amount` integer NOT NULL,
	`source` text NOT NULL,
	FOREIGN KEY (`distribution_id`) REFERENCES `distribution`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`account_id`) REFERENCES `account`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "distribution_item_source_check" CHECK("distribution_item"."source" IN ('surplus', 'extra'))
);
--> statement-breakpoint
CREATE TABLE `expense` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`month_id` integer NOT NULL,
	`category_id` integer,
	`description` text,
	`estimated_amount` integer NOT NULL,
	`actual_amount` integer,
	`paid` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`month_id`) REFERENCES `month`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`category_id`) REFERENCES `category`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `income` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`month_id` integer NOT NULL,
	`category_id` integer,
	`person_id` integer NOT NULL,
	`description` text,
	`amount` integer NOT NULL,
	`received_on` text,
	`type` text DEFAULT 'salary' NOT NULL,
	FOREIGN KEY (`month_id`) REFERENCES `month`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`category_id`) REFERENCES `category`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`person_id`) REFERENCES `person`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "income_type_check" CHECK("income"."type" IN ('salary', 'extra'))
);
--> statement-breakpoint
CREATE TABLE `month` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`year` integer NOT NULL,
	`month` integer NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`rule_set_id` integer NOT NULL,
	FOREIGN KEY (`rule_set_id`) REFERENCES `rule_set`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "month_month_check" CHECK("month"."month" BETWEEN 1 AND 12),
	CONSTRAINT "month_status_check" CHECK("month"."status" IN ('open', 'closed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `month_year_month_unique` ON `month` (`year`,`month`);--> statement-breakpoint
CREATE TABLE `person` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `rule_set` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`effective_from` text NOT NULL,
	`investment_base` integer NOT NULL,
	`surplus_threshold` integer NOT NULL,
	`investment_pct_above_threshold` integer NOT NULL,
	`share_floor` integer NOT NULL,
	`extra_income_investment_pct` integer NOT NULL,
	`reserve_target_months` integer NOT NULL
);
