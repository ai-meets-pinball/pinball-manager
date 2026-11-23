CREATE TABLE "umfrage_antwort_feedback" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"antwort_id" uuid NOT NULL,
	"schluessel" text NOT NULL,
	"feedback_id" uuid NOT NULL,
	CONSTRAINT "umfrage_antwort_feedback_unique" UNIQUE("antwort_id","schluessel")
);
--> statement-breakpoint
ALTER TABLE "umfrage_antworten" DROP CONSTRAINT "umfrage_antworten_feedback_id_feedback_id_fk";
--> statement-breakpoint
ALTER TABLE "umfrage_antwort_feedback" ADD CONSTRAINT "umfrage_antwort_feedback_antwort_id_umfrage_antworten_id_fk" FOREIGN KEY ("antwort_id") REFERENCES "public"."umfrage_antworten"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "umfrage_antwort_feedback" ADD CONSTRAINT "umfrage_antwort_feedback_feedback_id_feedback_id_fk" FOREIGN KEY ("feedback_id") REFERENCES "public"."feedback"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "umfrage_antworten" DROP COLUMN "feedback_id";--> statement-breakpoint
ALTER TABLE "umfrage_antwort_feedback" ENABLE ROW LEVEL SECURITY;
