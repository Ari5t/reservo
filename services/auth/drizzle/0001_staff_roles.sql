-- Hand-edited (design D2): a value added with ALTER TYPE ... ADD VALUE cannot be used in the same
-- transaction, and drizzle runs all pending migrations in one. So the enum type is recreated.
ALTER TYPE "public"."user_role" RENAME TO "user_role_old";--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('client', 'owner', 'operator', 'superadmin', 'admin', 'moderator');--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "role" TYPE "public"."user_role" USING "role"::text::"public"."user_role";--> statement-breakpoint
DROP TYPE "public"."user_role_old";--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "blocked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "must_change_password" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "users_one_superadmin_idx" ON "users" USING btree ("role") WHERE "users"."role" = 'superadmin';
