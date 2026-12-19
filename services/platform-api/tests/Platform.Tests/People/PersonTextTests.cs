using Platform.Core.People;

namespace Platform.Tests.People;

/// <summary>Names in prose (PLAN D111): given names first, title case, particles in lowercase.</summary>
public sealed class PersonTextTests
{
    [Theory]
    [InlineData("JUAN", "PÉREZ", "GARCÍA", "Juan Pérez García")]
    [InlineData("MARÍA DEL CARMEN", "DE LA CRUZ", "Y SOTO", "María del Carmen de la Cruz y Soto")]
    [InlineData("ANA", "LÓPEZ", null, "Ana López")]
    [InlineData("  LUIS  ", "GARZA ", "", "Luis Garza")]
    public void Prose_puts_given_names_first_in_title_case(string first, string paternal, string? maternal, string expected) =>
        Assert.Equal(expected, PersonText.Prose(first, paternal, maternal));

    [Fact]
    public void A_particle_that_starts_the_name_keeps_its_capital() =>
        Assert.Equal("De Jesús Ramírez", PersonText.Prose("DE JESÚS", "RAMÍREZ", null));
}
