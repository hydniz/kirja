CREATE TABLE "ai_usage" (
	"day" text NOT NULL,
	"user_id" text NOT NULL,
	"task" text NOT NULL,
	"model" text NOT NULL,
	"requests" integer NOT NULL,
	"estimated" integer NOT NULL,
	"input_tokens" bigint NOT NULL,
	"output_tokens" bigint NOT NULL,
	CONSTRAINT "ai_usage_day_user_id_task_model_pk" PRIMARY KEY("day","user_id","task","model")
);
--> statement-breakpoint
ALTER TABLE "server_settings" ADD COLUMN "ai_prices" jsonb;--> statement-breakpoint
ALTER TABLE "server_settings" ADD COLUMN "ai_limits" jsonb;