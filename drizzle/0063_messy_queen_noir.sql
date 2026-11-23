CREATE TABLE "umfrage_antworten" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"teilnahme_id" uuid NOT NULL,
	"frage_id" uuid NOT NULL,
	"wert" jsonb NOT NULL,
	"feedback_id" uuid,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "umfrage_antworten_unique" UNIQUE("teilnahme_id","frage_id")
);
--> statement-breakpoint
CREATE TABLE "umfrage_fragen" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"umfrage_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"abschnitt" text,
	"titel" text NOT NULL,
	"hinweis" text,
	"ausklapp_titel" text,
	"ausklapp_text" text,
	"einstellungen" jsonb NOT NULL,
	"mit_namen" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "umfrage_teilnahmen" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"umfrage_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"token" text NOT NULL,
	"test" boolean DEFAULT false NOT NULL,
	"eingeladen_am" timestamp,
	"erinnert_am" timestamp,
	"begonnen_am" timestamp,
	"fertig_am" timestamp,
	CONSTRAINT "umfrage_teilnahmen_token_unique" UNIQUE("token"),
	CONSTRAINT "umfrage_teilnahmen_unique" UNIQUE("umfrage_id","user_id","test")
);
--> statement-breakpoint
CREATE TABLE "umfragen" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"titel" text NOT NULL,
	"einleitung" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'entwurf' NOT NULL,
	"endet_am" timestamp,
	"gestartet_am" timestamp,
	"mail_betreff" text DEFAULT '' NOT NULL,
	"mail_text" text DEFAULT '' NOT NULL,
	"erinnerung_betreff" text DEFAULT '' NOT NULL,
	"erinnerung_text" text DEFAULT '' NOT NULL,
	"created_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "umfrage_antworten" ADD CONSTRAINT "umfrage_antworten_teilnahme_id_umfrage_teilnahmen_id_fk" FOREIGN KEY ("teilnahme_id") REFERENCES "public"."umfrage_teilnahmen"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "umfrage_antworten" ADD CONSTRAINT "umfrage_antworten_frage_id_umfrage_fragen_id_fk" FOREIGN KEY ("frage_id") REFERENCES "public"."umfrage_fragen"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "umfrage_antworten" ADD CONSTRAINT "umfrage_antworten_feedback_id_feedback_id_fk" FOREIGN KEY ("feedback_id") REFERENCES "public"."feedback"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "umfrage_fragen" ADD CONSTRAINT "umfrage_fragen_umfrage_id_umfragen_id_fk" FOREIGN KEY ("umfrage_id") REFERENCES "public"."umfragen"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "umfrage_teilnahmen" ADD CONSTRAINT "umfrage_teilnahmen_umfrage_id_umfragen_id_fk" FOREIGN KEY ("umfrage_id") REFERENCES "public"."umfragen"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "umfrage_teilnahmen" ADD CONSTRAINT "umfrage_teilnahmen_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "umfragen" ADD CONSTRAINT "umfragen_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "umfrage_fragen_umfrage" ON "umfrage_fragen" USING btree ("umfrage_id","position");--> statement-breakpoint
ALTER TABLE "umfragen" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "umfrage_fragen" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "umfrage_teilnahmen" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "umfrage_antworten" ENABLE ROW LEVEL SECURITY;
