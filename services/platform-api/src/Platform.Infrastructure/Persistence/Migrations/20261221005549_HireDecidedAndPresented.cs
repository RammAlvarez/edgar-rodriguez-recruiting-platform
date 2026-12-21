using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Platform.Infrastructure.Persistence.MigrationSql;

#nullable disable

namespace Platform.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class HireDecidedAndPresented : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateOnly>(
                name: "hire_decided_on",
                schema: "platform",
                table: "candidates",
                type: "date",
                nullable: true);

            migrationBuilder.Sql(RecruitingReportsSql.AttributionBackfill);
            migrationBuilder.Sql(RecruitingReportsSql.PresentedUp);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(RecruitingReportsSql.PresentedDown);

            migrationBuilder.DropColumn(
                name: "hire_decided_on",
                schema: "platform",
                table: "candidates");
        }
    }
}
