ALTER TABLE "auth_sessions" ADD COLUMN "ended_at" bigint;--> statement-breakpoint
ALTER TABLE "auth_sessions" ADD COLUMN "forget" boolean DEFAULT false NOT NULL;