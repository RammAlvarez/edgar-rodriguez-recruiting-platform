using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace Platform.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class CandidateEmailsAndReferredBy : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "referred_by",
                schema: "platform",
                table: "candidates",
                type: "text",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "candidate_emails",
                schema: "platform",
                columns: table => new
                {
                    id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityAlwaysColumn),
                    uid = table.Column<Guid>(type: "uuid", nullable: false, defaultValueSql: "gen_random_uuid()"),
                    candidate_id = table.Column<Guid>(type: "uuid", nullable: false),
                    kind = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    sent_to = table.Column<string>(type: "citext", nullable: false),
                    sent_by = table.Column<Guid>(type: "uuid", nullable: true),
                    acting_for_user_id = table.Column<Guid>(type: "uuid", nullable: true),
                    sent_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_candidate_emails", x => x.id);
                    table.UniqueConstraint("ak_candidate_emails_uid", x => x.uid);
                    table.ForeignKey(
                        name: "fk_candidate_emails_candidates_candidate_id",
                        column: x => x.candidate_id,
                        principalSchema: "platform",
                        principalTable: "candidates",
                        principalColumn: "uid",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_candidate_emails_users_acting_for_user_id",
                        column: x => x.acting_for_user_id,
                        principalSchema: "platform",
                        principalTable: "users",
                        principalColumn: "uid",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_candidate_emails_users_sent_by",
                        column: x => x.sent_by,
                        principalSchema: "platform",
                        principalTable: "users",
                        principalColumn: "uid",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ix_candidate_emails_acting_for_user_id",
                schema: "platform",
                table: "candidate_emails",
                column: "acting_for_user_id");

            migrationBuilder.CreateIndex(
                name: "ix_candidate_emails_candidate_id_kind_sent_at",
                schema: "platform",
                table: "candidate_emails",
                columns: new[] { "candidate_id", "kind", "sent_at" });

            migrationBuilder.CreateIndex(
                name: "ix_candidate_emails_sent_by",
                schema: "platform",
                table: "candidate_emails",
                column: "sent_by");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "candidate_emails",
                schema: "platform");

            migrationBuilder.DropColumn(
                name: "referred_by",
                schema: "platform",
                table: "candidates");
        }
    }
}
