using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Platform.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class PeopleSearchKey : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "search_key",
                schema: "platform",
                table: "people",
                type: "text",
                nullable: false,
                computedColumnSql: "translate(lower(first_names || ' ' || last_name_paternal || ' ' || COALESCE(last_name_maternal, '')), 'ÁÉÍÓÚÜÑÀÈÌÒÙáéíóúüñàèìòù', 'aeiouunaeiouaeiouunaeiou')",
                stored: true);

            migrationBuilder.CreateIndex(
                name: "ix_people_search_key_trgm",
                schema: "platform",
                table: "people",
                column: "search_key")
                .Annotation("Npgsql:IndexMethod", "gin")
                .Annotation("Npgsql:IndexOperators", new[] { "gin_trgm_ops" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ix_people_search_key_trgm",
                schema: "platform",
                table: "people");

            migrationBuilder.DropColumn(
                name: "search_key",
                schema: "platform",
                table: "people");
        }
    }
}
