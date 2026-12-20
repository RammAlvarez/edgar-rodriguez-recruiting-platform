using Microsoft.EntityFrameworkCore.Migrations;
using Platform.Infrastructure.Persistence.MigrationSql;

#nullable disable

namespace Platform.Infrastructure.Persistence.Migrations
{
    /// <summary>PLAN D123: the completeness view adds <c>delivered_completeness</c> for Nómina → Personal; no table changes.</summary>
    public partial class DeliveredCompletenessForPayroll : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(PeopleSql.DeliveredCompletenessUp);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(PeopleSql.DeliveredCompletenessDown);
        }
    }
}
