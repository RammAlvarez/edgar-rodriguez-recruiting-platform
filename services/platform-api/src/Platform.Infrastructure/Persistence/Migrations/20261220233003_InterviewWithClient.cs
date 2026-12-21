using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Platform.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class InterviewWithClient : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "client_contact_id",
                schema: "platform",
                table: "interviews",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "with_client",
                schema: "platform",
                table: "interviews",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateIndex(
                name: "ix_interviews_client_contact_id",
                schema: "platform",
                table: "interviews",
                column: "client_contact_id");

            migrationBuilder.AddForeignKey(
                name: "fk_interviews_client_contacts_client_contact_id",
                schema: "platform",
                table: "interviews",
                column: "client_contact_id",
                principalSchema: "platform",
                principalTable: "client_contacts",
                principalColumn: "uid",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "fk_interviews_client_contacts_client_contact_id",
                schema: "platform",
                table: "interviews");

            migrationBuilder.DropIndex(
                name: "ix_interviews_client_contact_id",
                schema: "platform",
                table: "interviews");

            migrationBuilder.DropColumn(
                name: "client_contact_id",
                schema: "platform",
                table: "interviews");

            migrationBuilder.DropColumn(
                name: "with_client",
                schema: "platform",
                table: "interviews");
        }
    }
}
