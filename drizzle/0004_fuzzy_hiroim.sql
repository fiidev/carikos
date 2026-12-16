CREATE TABLE "demo_clock_changes" (
	"idempotency_key" varchar(120) PRIMARY KEY NOT NULL,
	"minutes" integer NOT NULL,
	"resulting_now" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
