using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Platform.Core.Abstractions;
using Platform.Core.Audit;
using Platform.Core.People;
using Platform.Core.Users;
using Platform.Tests.Support;

namespace Platform.Tests.People;

/// <summary>SPEC §3.2 document vault: presign → upload → confirm, versions, review, completeness and the download log.</summary>
public sealed class DocumentTests(ApiFactory factory) : ApiTest(factory)
{
    private HttpClient _admin = null!;
    private Guid _person;
    private Dictionary<string, string> _types = null!;

    private async Task Arrange()
    {
        _admin = await AsOwner();
        _person = (await BodyOf(await _admin.PostAsJsonAsync("/v1/people", PeopleTests.NewPerson()))).GetProperty("id").GetGuid();
        _types = (await BodyOf(await _admin.GetAsync("/v1/catalogs"))).GetProperty("documentTypes").EnumerateArray()
            .ToDictionary(t => t.GetProperty("code").GetString()!, t => t.GetProperty("id").GetString()!);
    }

    /// <summary>The browser's three steps, with the fake bucket standing in for the PUT.</summary>
    private async Task<HttpResponseMessage> Upload(string code, long size = 200_000, string contentType = "application/pdf",
        string fileName = "ine frente.pdf", string? issuedAt = null, string? expiresAt = null)
    {
        var presign = await BodyOf(await _admin.PostAsJsonAsync("/v1/files/presign-upload",
            new { personId = _person, documentTypeId = _types[code], fileName, contentType, sizeBytes = size }));
        var key = presign.GetProperty("storageKey").GetString()!;
        Factory.Storage.Put(key, size, contentType);
        return await _admin.PostAsJsonAsync($"/v1/people/{_person}/documents",
            new { documentTypeId = _types[code], storageKey = key, originalFilename = fileName, issuedAt, expiresAt });
    }

    private async Task<JsonElement> Checklist() => await BodyOf(await _admin.GetAsync($"/v1/people/{_person}/documents"));

    [Fact]
    public async Task The_api_decides_the_key_and_signs_the_content_type()
    {
        await Arrange();

        var presign = await BodyOf(await _admin.PostAsJsonAsync("/v1/files/presign-upload",
            new { personId = _person, documentTypeId = _types["INE"], fileName = "../../etc/passwd.pdf", contentType = "application/pdf", sizeBytes = 1000 }));

        Assert.Matches($"^people/{_person}/INE/[0-9a-f-]{{36}}\\.pdf$", presign.GetProperty("storageKey").GetString());
        Assert.Equal("application/pdf", presign.GetProperty("headers").GetProperty("Content-Type").GetString());
        Assert.Equal(1000, Factory.Storage.PresignedSizes.Single(p => p.Key == presign.GetProperty("storageKey").GetString()).SizeBytes);
    }

    [Theory]
    [InlineData("application/x-msdownload", 1000, "contentType")]
    [InlineData("application/pdf", 10 * 1024 * 1024 + 1, "sizeBytes")]
    public async Task Only_pdf_jpg_png_up_to_10_mb(string contentType, long size, string field)
    {
        await Arrange();
        var response = await _admin.PostAsJsonAsync("/v1/files/presign-upload",
            new { personId = _person, documentTypeId = _types["INE"], fileName = "x", contentType, sizeBytes = size });
        Assert.Contains(field, (await ErrorsOf(response)).Keys);
    }

    [Fact]
    public async Task The_same_upload_confirmed_at_once_is_registered_once_and_the_others_get_a_field_message()
    {
        await Arrange();
        var presign = await BodyOf(await _admin.PostAsJsonAsync("/v1/files/presign-upload",
            new { personId = _person, documentTypeId = _types["INE"], fileName = "ine.pdf", contentType = "application/pdf", sizeBytes = 200_000 }));
        var key = presign.GetProperty("storageKey").GetString()!;
        Factory.Storage.Put(key, 200_000, "application/pdf");

        var results = await Task.WhenAll(Enumerable.Range(0, 3).Select(_ => _admin.PostAsJsonAsync($"/v1/people/{_person}/documents",
            new { documentTypeId = _types["INE"], storageKey = key, originalFilename = "ine.pdf", issuedAt = (string?)null, expiresAt = "2030-12-31" })));

        Assert.Equal(1, results.Count(r => r.StatusCode == HttpStatusCode.OK));
        Assert.All(results.Where(r => r.StatusCode != HttpStatusCode.OK), r => Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode));
        Assert.Equal(1, await WithDb(db => db.Set<PersonDocument>().CountAsync(d => d.PersonId == _person)));
    }

    [Fact]
    public async Task Confirm_records_a_delivered_document_with_a_sanitized_name()
    {
        await Arrange();

        var doc = await BodyOf(await Upload("INE", fileName: "C:\\fotos\\INE <frente>.PDF", expiresAt: "2030-12-31"));

        Assert.Equal("delivered", doc.GetProperty("status").GetString());
        Assert.Equal("INE _frente_.pdf", doc.GetProperty("originalFilename").GetString());
        Assert.Equal(1, doc.GetProperty("version").GetInt32());
    }

    [Fact]
    public async Task Confirm_refuses_keys_of_another_person_missing_objects_and_files_that_break_the_limits()
    {
        await Arrange();
        var other = (await BodyOf(await _admin.PostAsJsonAsync("/v1/people", PeopleTests.NewPerson(curp: null, rfc: null))))
            .GetProperty("id").GetGuid();
        var foreignKey = $"people/{other}/INE/{Guid.NewGuid()}.pdf";
        Factory.Storage.Put(foreignKey, 1000, "application/pdf");
        Assert.Contains("storageKey", (await ErrorsOf(await _admin.PostAsJsonAsync($"/v1/people/{_person}/documents",
            new { documentTypeId = _types["INE"], storageKey = foreignKey, originalFilename = "a.pdf" }))).Keys);

        var missing = $"people/{_person}/INE/{Guid.NewGuid()}.pdf";
        Assert.Equal(["No encontramos el archivo; vuelve a subirlo."], (await ErrorsOf(await _admin.PostAsJsonAsync(
            $"/v1/people/{_person}/documents", new { documentTypeId = _types["INE"], storageKey = missing, originalFilename = "a.pdf" })))["storageKey"]);

        // The browser sent more than it announced: the object is deleted and nothing is recorded.
        var big = $"people/{_person}/CURP/{Guid.NewGuid()}.pdf";
        Factory.Storage.Put(big, 11 * 1024 * 1024, "application/pdf");
        var tooBig = await _admin.PostAsJsonAsync($"/v1/people/{_person}/documents",
            new { documentTypeId = _types["CURP"], storageKey = big, originalFilename = "curp.pdf" });
        Assert.Equal(HttpStatusCode.BadRequest, tooBig.StatusCode);
        Assert.DoesNotContain(Factory.Storage.Objects.Keys, k => k.Item2 == big);
    }

    [Theory]
    [InlineData("application/pdf", new byte[] { 0x4D, 0x5A, 0x90, 0x00 })] // an executable renamed .pdf (MZ)
    [InlineData("image/jpeg", new byte[] { 0x25, 0x50, 0x44, 0x46, 0x2D })] // a PDF sent as a photo
    [InlineData("image/png", new byte[] { 0xFF, 0xD8, 0xFF, 0xE0 })] // a JPG named .png
    public async Task Confirm_refuses_a_file_whose_bytes_are_not_its_type(string contentType, byte[] head)
    {
        // FORMS run (D-027): only the declared type was checked, so «programa.pdf» was recorded as an INE.
        await Arrange();
        var key = $"people/{_person}/INE/{Guid.NewGuid()}.{DocumentFiles.Extensions[contentType]}";
        Factory.Storage.Put(key, 2000, contentType, head);

        var response = await _admin.PostAsJsonAsync($"/v1/people/{_person}/documents",
            new { documentTypeId = _types["INE"], storageKey = key, originalFilename = "ine.pdf" });

        Assert.Equal([DocumentFiles.NotAFile], (await ErrorsOf(response))["storageKey"]);
        Assert.DoesNotContain(Factory.Storage.Objects.Keys, k => k.Item2.StartsWith($"people/{_person}/", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Confirm_pins_a_copy_so_overwriting_the_upload_url_afterwards_does_not_change_the_stored_document()
    {
        await Arrange();
        var presign = await BodyOf(await _admin.PostAsJsonAsync("/v1/files/presign-upload",
            new { personId = _person, documentTypeId = _types["INE"], fileName = "ine.pdf", contentType = "application/pdf", sizeBytes = 2000 }));
        var uploadKey = presign.GetProperty("storageKey").GetString()!;
        Factory.Storage.Put(uploadKey, 2000, "application/pdf");

        var confirmed = await BodyOf(await _admin.PostAsJsonAsync($"/v1/people/{_person}/documents",
            new { documentTypeId = _types["INE"], storageKey = uploadKey, originalFilename = "ine.pdf" }));

        // The upload key is gone; the document lives under a key no upload URL was ever signed for.
        Assert.DoesNotContain(Factory.Storage.Objects.Keys, k => k.Item2 == uploadKey);
        var finalKey = Assert.Single(Factory.Storage.Copies, c => c.Source == uploadKey).Destination;
        Assert.Matches($"^people/{_person}/INE/stored/[0-9a-f-]{{36}}\\.pdf$", finalKey);

        // The old URL is replayed with an executable: it only creates a new, unconfirmed object under the old key.
        Factory.Storage.Put(uploadKey, 50, "application/pdf", [0x4D, 0x5A]);
        var url = await BodyOf(await _admin.GetAsync($"/v1/documents/{confirmed.GetProperty("id").GetGuid()}/url"));
        Assert.Contains(finalKey, url.GetProperty("url").GetString());
        Assert.Equal("%PDF-1.4"u8.ToArray(), Factory.Storage.Contents[(StorageBucket.Documents, finalKey)]);
        // ...and it cannot be confirmed as a second document with those bytes: the checks run again on its copy.
        var replay = await _admin.PostAsJsonAsync($"/v1/people/{_person}/documents",
            new { documentTypeId = _types["INE"], storageKey = uploadKey, originalFilename = "ine.pdf" });
        Assert.Equal(HttpStatusCode.BadRequest, replay.StatusCode);
    }

    [Fact]
    public async Task A_reupload_is_a_new_version_and_the_previous_one_is_kept()
    {
        await Arrange();
        var first = (await BodyOf(await Upload("CURP"))).GetProperty("id").GetGuid();

        var second = await BodyOf(await Upload("CURP", fileName: "curp nueva.pdf"));

        Assert.Equal(2, second.GetProperty("version").GetInt32());
        var current = (await Checklist()).GetProperty("items").EnumerateArray().Single(i => i.GetProperty("code").GetString() == "CURP");
        Assert.Equal(second.GetProperty("id").GetGuid(), current.GetProperty("current").GetProperty("id").GetGuid());
        var previous = await WithDb(db => db.Set<PersonDocument>().SingleAsync(d => d.Uid == first));
        Assert.Equal(second.GetProperty("id").GetGuid(), previous.SupersededBy);

        var stale = await _admin.PostAsJsonAsync($"/v1/documents/{first}/validate", new { seenStatus = "delivered" });
        Assert.Equal(HttpStatusCode.Conflict, stale.StatusCode);
    }

    [Fact]
    public async Task Completeness_counts_only_validated_documents()
    {
        await Arrange();
        // The default candidate template requires INE, CURP, RFC, NSS, ACTA_NAC and DOMICILIO.
        Assert.Equal("0.00", (await Checklist()).GetProperty("completeness").GetString());

        var ine = (await BodyOf(await Upload("INE", expiresAt: "2030-01-01"))).GetProperty("id").GetGuid();
        var curp = (await BodyOf(await Upload("CURP"))).GetProperty("id").GetGuid();
        var rfc = (await BodyOf(await Upload("RFC"))).GetProperty("id").GetGuid();
        await Upload("CV");
        // Delivered but nobody reviewed them: nothing counts yet (PLAN D114) — but Nómina's figure counts them (D123, review round 1).
        var delivered = await Checklist();
        Assert.Equal("0.00", delivered.GetProperty("completeness").GetString());
        Assert.Equal("50.00", delivered.GetProperty("deliveredCompleteness").GetString());

        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/documents/{ine}/validate", new { seenStatus = "delivered" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/documents/{curp}/validate", new { seenStatus = "delivered" })).StatusCode);
        Assert.Equal("33.33", (await Checklist()).GetProperty("completeness").GetString());

        Assert.Equal(["Indica el motivo del rechazo; la persona lo verá."],
            (await ErrorsOf(await _admin.PostAsJsonAsync($"/v1/documents/{rfc}/reject", new { reason = " " })))["reason"]);
        await _admin.PostAsJsonAsync($"/v1/documents/{rfc}/reject", new { reason = "Ilegible", seenStatus = "delivered" });

        var checklist = await Checklist();
        Assert.Equal("33.33", checklist.GetProperty("completeness").GetString());
        var cv = checklist.GetProperty("items").EnumerateArray().Single(i => i.GetProperty("code").GetString() == "CV");
        Assert.False(cv.GetProperty("isRequired").GetBoolean());
    }

    [Fact]
    public async Task A_fixed_validity_runs_from_the_issue_date_given_at_upload_and_never_from_the_upload()
    {
        await Arrange();
        var issued = DateOnly.FromDateTime(DateTime.UtcNow).AddDays(-10);
        var domicilio = await BodyOf(await Upload("DOMICILIO", issuedAt: issued.ToString("O", CultureInfo.InvariantCulture)));
        Assert.Equal(issued.AddDays(90).ToString("O", CultureInfo.InvariantCulture), domicilio.GetProperty("expiresAt").GetString());

        // Without an issue date the expiry stays empty until «Validar» asks for it (PLAN D115; audit A-2).
        var undated = await BodyOf(await Upload("DOMICILIO"));
        Assert.Equal(JsonValueKind.Null, undated.GetProperty("expiresAt").ValueKind);

        var expired = await Upload("INE", expiresAt: "2020-01-01");
        Assert.Equal(["El documento ya está vencido; sube uno vigente."], (await ErrorsOf(expired))["expiresAt"]);
    }

    [Fact]
    public async Task Validating_a_type_with_a_fixed_validity_asks_the_issue_date_and_the_expiry_is_issue_plus_its_days()
    {
        await Arrange();
        var doc = (await BodyOf(await Upload("DOMICILIO"))).GetProperty("id").GetGuid();
        var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow,
            TimeZoneInfo.FindSystemTimeZoneById(ClockExtensions.DefaultTimeZone)).DateTime);

        Assert.Equal(["Indica la fecha de emisión del documento."],
            (await ErrorsOf(await _admin.PostAsJsonAsync($"/v1/documents/{doc}/validate", new { seenStatus = "delivered" })))["issuedAt"]);
        Assert.Equal(["La fecha de emisión no puede ser posterior a hoy."], (await ErrorsOf(await _admin.PostAsJsonAsync(
            $"/v1/documents/{doc}/validate", new { seenStatus = "delivered", issuedAt = Iso(today.AddDays(1)) })))["issuedAt"]);
        // A comprobante issued four months ago has already run out its 90 days.
        var stale = await _admin.PostAsJsonAsync($"/v1/documents/{doc}/validate", new { seenStatus = "delivered", issuedAt = Iso(today.AddDays(-120)) });
        Assert.StartsWith("Con esa fecha de emisión el documento venció el ", (await ErrorsOf(stale))["issuedAt"].Single(), StringComparison.Ordinal);

        var issued = today.AddDays(-30);
        var validated = await BodyOf(await _admin.PostAsJsonAsync($"/v1/documents/{doc}/validate",
            new { seenStatus = "delivered", issuedAt = Iso(issued) }));

        Assert.Equal("validated", validated.GetProperty("status").GetString());
        Assert.Equal(Iso(issued), validated.GetProperty("issuedAt").GetString());
        Assert.Equal(Iso(issued.AddDays(90)), validated.GetProperty("expiresAt").GetString());
    }

    [Fact]
    public async Task Validating_a_type_without_a_fixed_validity_asks_until_when_it_is_valid()
    {
        await Arrange();
        var doc = (await BodyOf(await Upload("INE"))).GetProperty("id").GetGuid();

        Assert.Equal(["Indica hasta cuándo está vigente el documento."], (await ErrorsOf(await _admin.PostAsJsonAsync($"/v1/documents/{doc}/validate", new { seenStatus = "delivered" })))["expiresAt"]);
        Assert.Equal(["El documento ya está vencido; pide uno vigente."], (await ErrorsOf(await _admin.PostAsJsonAsync(
            $"/v1/documents/{doc}/validate", new { seenStatus = "delivered", expiresAt = "2020-01-01" })))["expiresAt"]);

        var validated = await BodyOf(await _admin.PostAsJsonAsync($"/v1/documents/{doc}/validate", new { seenStatus = "delivered", expiresAt = "2031-12-31" }));
        Assert.Equal("2031-12-31", validated.GetProperty("expiresAt").GetString());

        // A type that never expires takes no date.
        var curp = (await BodyOf(await Upload("CURP"))).GetProperty("id").GetGuid();
        var plain = await BodyOf(await _admin.PostAsJsonAsync($"/v1/documents/{curp}/validate", new { seenStatus = "delivered", expiresAt = "2031-12-31" }));
        Assert.Equal(JsonValueKind.Null, plain.GetProperty("expiresAt").ValueKind);
    }

    [Fact]
    public async Task An_expired_document_reads_vencido_counts_as_missing_and_may_be_validated_again_with_a_new_date()
    {
        await Arrange();
        var doc = (await BodyOf(await Upload("INE"))).GetProperty("id").GetGuid();
        // Validated in the past, valid until a date that has gone by since.
        Factory.Clock.SetMonterrey(new DateTime(2025, 1, 10, 12, 0, 0));
        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/documents/{doc}/validate", new { seenStatus = "delivered", expiresAt = "2025-06-30" })).StatusCode);
        Factory.Clock.Now = null;

        var checklist = await Checklist();
        var ine = checklist.GetProperty("items").EnumerateArray().Single(i => i.GetProperty("code").GetString() == "INE").GetProperty("current");
        Assert.Equal("expired", ine.GetProperty("status").GetString());
        Assert.Equal("0.00", checklist.GetProperty("completeness").GetString());

        // The reviewer saw «Vencido»: a new «Vigente hasta» validates it again.
        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/documents/{doc}/validate",
            new { seenStatus = "expired", expiresAt = "2031-12-31" })).StatusCode);
        Assert.Equal("16.66", (await Checklist()).GetProperty("completeness").GetString());
    }

    [Fact]
    public async Task A_decision_on_a_document_someone_else_already_decided_answers_409_and_changes_nothing()
    {
        await Arrange();
        var doc = (await BodyOf(await Upload("CURP"))).GetProperty("id").GetGuid();
        var (_, lauraHttp) = await SignedIn(UserRole.Administrator, [.. PermissionModules.All.Select(m => new UserPermission { Module = m })]);

        // Mónica validates; Laura, from a page that still shows «Entregado», rejects (audit E-7).
        var validated = await BodyOf(await _admin.PostAsJsonAsync($"/v1/documents/{doc}/validate", new { seenStatus = "delivered" }));
        var stale = await lauraHttp.PostAsJsonAsync($"/v1/documents/{doc}/reject", new { reason = "La foto está borrosa", seenStatus = "delivered" });

        Assert.Equal(HttpStatusCode.Conflict, stale.StatusCode);
        Assert.Equal(DocumentEndpoints.AlreadyReviewed, await DetailOf(stale));
        var stored = await WithDb(db => db.Set<PersonDocument>().SingleAsync(d => d.Uid == doc));
        Assert.Equal(DocumentStatus.Validated, stored.Status);
        Assert.Null(stored.RejectionReason);
        // A second «Validar» from the same stale page is refused too.
        Assert.Equal(HttpStatusCode.Conflict,
            (await lauraHttp.PostAsJsonAsync($"/v1/documents/{doc}/validate", new { seenStatus = "delivered" })).StatusCode);

        // Staff see who decided and when; the decision of a page that saw «Validado» goes through.
        Assert.False(string.IsNullOrEmpty(validated.GetProperty("reviewedByName").GetString()));
        var row = (await Checklist()).GetProperty("items").EnumerateArray().Single(i => i.GetProperty("code").GetString() == "CURP").GetProperty("current");
        Assert.Equal(validated.GetProperty("reviewedByName").GetString(), row.GetProperty("reviewedByName").GetString());
        Assert.Equal(JsonValueKind.String, row.GetProperty("validatedAt").ValueKind);
        var overturned = await BodyOf(await lauraHttp.PostAsJsonAsync($"/v1/documents/{doc}/reject", new { reason = "La foto está borrosa", seenStatus = "validated" }));
        Assert.Equal("rejected", overturned.GetProperty("status").GetString());
        Assert.NotEqual(validated.GetProperty("reviewedByName").GetString(), overturned.GetProperty("reviewedByName").GetString());
    }

    [Fact]
    public async Task A_decision_without_the_status_the_page_showed_is_refused_with_400()
    {
        await Arrange();
        var doc = (await BodyOf(await Upload("CURP"))).GetProperty("id").GetGuid();

        Assert.Equal([DocumentEndpoints.SeenStatusRequired], (await ErrorsOf(await _admin.PostAsync($"/v1/documents/{doc}/validate", null)))["seenStatus"]);
        Assert.Equal([DocumentEndpoints.SeenStatusRequired],
            (await ErrorsOf(await _admin.PostAsJsonAsync($"/v1/documents/{doc}/validate", new { expiresAt = "2031-12-31" })))["seenStatus"]);
        Assert.Equal([DocumentEndpoints.SeenStatusRequired],
            (await ErrorsOf(await _admin.PostAsJsonAsync($"/v1/documents/{doc}/reject", new { reason = "Ilegible" })))["seenStatus"]);
        Assert.Equal(DocumentStatus.Delivered, (await WithDb(db => db.Set<PersonDocument>().SingleAsync(d => d.Uid == doc))).Status);
    }

    [Fact]
    public async Task A_decision_committed_between_the_check_and_the_save_fails_on_the_xmin_token()
    {
        await Arrange();
        var doc = (await BodyOf(await Upload("CURP"))).GetProperty("id").GetGuid();

        // Both reviewers read «Entregado»; the first decision commits, the second save loses on the row version (D116).
        await WithDb(async first =>
        {
            var a = await first.Set<PersonDocument>().SingleAsync(d => d.Uid == doc);
            await WithDb(async second =>
            {
                var b = await second.Set<PersonDocument>().SingleAsync(d => d.Uid == doc);
                b.Status = DocumentStatus.Validated;
                await second.SaveChangesAsync();
            });
            a.Status = DocumentStatus.Rejected;
            a.RejectionReason = "Ilegible";
            await Assert.ThrowsAsync<DbUpdateConcurrencyException>(() => first.SaveChangesAsync());
        });
        var stored = await WithDb(db => db.Set<PersonDocument>().SingleAsync(d => d.Uid == doc));
        Assert.Equal(DocumentStatus.Validated, stored.Status);
        Assert.Null(stored.RejectionReason);
    }

    [Fact]
    public async Task An_upload_whose_previous_version_is_reviewed_meanwhile_registers_nothing()
    {
        await Arrange();
        var doc = (await BodyOf(await Upload("CURP"))).GetProperty("id").GetGuid();

        // The upload read the current version; a review commits before it supersedes it: the save loses on the row
        // version and nothing is registered (the route then answers 409 «Tu documento cambió…» and deletes its copy).
        await WithDb(async first =>
        {
            var previous = await first.Set<PersonDocument>().SingleAsync(d => d.Uid == doc);
            await WithDb(async second =>
            {
                var b = await second.Set<PersonDocument>().SingleAsync(d => d.Uid == doc);
                b.Status = DocumentStatus.Validated;
                await second.SaveChangesAsync();
            });
            var next = new PersonDocument
            {
                PersonId = previous.PersonId,
                DocumentTypeId = previous.DocumentTypeId,
                StorageKey = previous.StorageKey + ".v2",
                OriginalFilename = "curp.pdf",
                ContentType = "application/pdf",
                SizeBytes = 1000,
                Version = previous.Version + 1,
            };
            Assert.False(await DocumentEndpoints.SaveNewVersionAsync(first, previous, next, CancellationToken.None));
        });
        var versions = await WithDb(db => db.Set<PersonDocument>().AsNoTracking().Where(d => d.PersonId == _person).ToListAsync());
        var current = Assert.Single(versions);
        Assert.Equal(DocumentStatus.Validated, current.Status);
        Assert.Null(current.SupersededBy);
    }

    private static string Iso(DateOnly d) => d.ToString("O", CultureInfo.InvariantCulture);

    [Fact]
    public async Task Viewing_and_downloading_are_presigned_for_15_minutes_and_logged()
    {
        await Arrange();
        var doc = (await BodyOf(await Upload("CURP", fileName: "curp.pdf"))).GetProperty("id").GetGuid();

        var view = await BodyOf(await _admin.GetAsync($"/v1/documents/{doc}/url"));
        var download = await _admin.GetAsync($"/v1/documents/{doc}/url?download=true");

        Assert.InRange(view.GetProperty("expiresAt").GetDateTimeOffset() - DateTimeOffset.UtcNow,
            TimeSpan.FromMinutes(14), TimeSpan.FromMinutes(15));
        Assert.Equal(HttpStatusCode.OK, download.StatusCode);
        Assert.Contains(Factory.Storage.Downloads, d => d.DownloadAs == "curp.pdf");
        var log = await WithDb(db => db.Set<DataAccessEntry>().Where(e => e.DocumentId == doc).OrderBy(e => e.Id).ToListAsync());
        Assert.Equal([DataAccessKind.ViewDocument, DataAccessKind.DownloadDocument], log.Select(e => e.Access));
        Assert.All(log, e => Assert.Equal(_person, e.PersonId));
    }

    [Fact]
    public async Task Clients_never_reach_documents_and_recruiters_only_those_of_their_candidates()
    {
        await Arrange();
        var doc = (await BodyOf(await Upload("CURP"))).GetProperty("id").GetGuid();

        var client = await As(UserRole.Client);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync($"/v1/documents/{doc}/url")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync($"/v1/people/{_person}/documents")).StatusCode);

        // PLAN D73: this person is nobody's candidate, so a recruiter cannot tell it exists.
        var recruiter = await As(UserRole.Recruiter);
        Assert.Equal(HttpStatusCode.NotFound, (await recruiter.GetAsync($"/v1/documents/{doc}/url")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await recruiter.GetAsync($"/v1/people/{_person}/documents")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await recruiter.PostAsync($"/v1/documents/{doc}/validate", null)).StatusCode);
    }
}
