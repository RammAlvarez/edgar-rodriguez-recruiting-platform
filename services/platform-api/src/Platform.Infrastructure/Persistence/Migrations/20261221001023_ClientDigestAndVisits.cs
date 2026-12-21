using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace Platform.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class ClientDigestAndVisits : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "client_daily_digest",
                schema: "platform",
                table: "users",
                type: "boolean",
                nullable: false,
                defaultValue: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "client_digest_through",
                schema: "platform",
                table: "users",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "client_opening_visits",
                schema: "platform",
                columns: table => new
                {
                    id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityAlwaysColumn),
                    uid = table.Column<Guid>(type: "uuid", nullable: false, defaultValueSql: "gen_random_uuid()"),
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    job_opening_id = table.Column<Guid>(type: "uuid", nullable: false),
                    seen_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_client_opening_visits", x => x.id);
                    table.UniqueConstraint("ak_client_opening_visits_uid", x => x.uid);
                    table.ForeignKey(
                        name: "fk_client_opening_visits_job_openings_job_opening_id",
                        column: x => x.job_opening_id,
                        principalSchema: "platform",
                        principalTable: "job_openings",
                        principalColumn: "uid",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_client_opening_visits_users_user_id",
                        column: x => x.user_id,
                        principalSchema: "platform",
                        principalTable: "users",
                        principalColumn: "uid",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_client_opening_visits_job_opening_id",
                schema: "platform",
                table: "client_opening_visits",
                column: "job_opening_id");

            migrationBuilder.CreateIndex(
                name: "ix_client_opening_visits_user_id_job_opening_id",
                schema: "platform",
                table: "client_opening_visits",
                columns: new[] { "user_id", "job_opening_id" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "client_opening_visits",
                schema: "platform");

            migrationBuilder.DropColumn(
                name: "client_daily_digest",
                schema: "platform",
                table: "users");

            migrationBuilder.DropColumn(
                name: "client_digest_through",
                schema: "platform",
                table: "users");
        }
    }
}
