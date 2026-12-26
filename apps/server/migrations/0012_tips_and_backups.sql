ALTER TABLE "server_settings" ADD COLUMN "last_backup_at" bigint;--> statement-breakpoint
ALTER TABLE "user_settings" ADD COLUMN "seen_tips" jsonb;