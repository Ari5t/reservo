-- Venues that predate moderation become active; new ones start as pending.
ALTER TABLE "venues" ADD COLUMN "status" text DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE "venues" ALTER COLUMN "status" SET DEFAULT 'pending';--> statement-breakpoint
ALTER TABLE "venues" ADD COLUMN "status_reason" text;
