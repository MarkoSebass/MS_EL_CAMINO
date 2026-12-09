using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.EntityFrameworkCore;
using Microsoft.OpenApi;
using MS_EL_CAMINO.Data;
using MS_EL_CAMINO.Services;

var builder = WebApplication.CreateBuilder(args);

// ============================================================================
// 1. CONFIGURACIÓN DE BASE DE DATOS (Entity Framework Core con PostgreSQL / Supabase)
// ============================================================================
var connectionString = builder.Configuration.GetConnectionString("DefaultConnection");
builder.Services.AddDbContext<ApplicationDbContext>(options =>
{
    options.UseNpgsql(connectionString, npgsqlOptions =>
    {
        // Reintentos automáticos para conexiones remotas / cloud (Supabase Pooler)
        npgsqlOptions.EnableRetryOnFailure(
            maxRetryCount: 5,
            maxRetryDelay: TimeSpan.FromSeconds(5),
            errorCodesToAdd: null);
    });
});

// ============================================================================
// 2. INYECCIÓN DE DEPENDENCIAS (Servicios de Aplicación)
// ============================================================================
builder.Services.AddScoped<IPasswordHasherService, PasswordHasherService>();
builder.Services.AddScoped<IGamingHubService, GamingHubService>();

// ============================================================================
// 3. CONFIGURACIÓN DE AUTENTICACIÓN Y COOKIES
// ============================================================================
builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme)
    .AddCookie(options =>
    {
        options.Cookie.Name = "ElCamino.AuthSession";
        options.LoginPath = "/Login";
        options.LogoutPath = "/Login/Logout";
        options.AccessDeniedPath = "/Login";
        options.Cookie.HttpOnly = true;
        options.Cookie.SameSite = SameSiteMode.Lax;
        options.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
        options.ExpireTimeSpan = TimeSpan.FromHours(8);
        options.SlidingExpiration = true;
        options.Events.OnRedirectToLogin = context =>
        {
            // Si la petición proviene de un endpoint de API (/api/), responder 401 en vez de redirigir a HTML
            if (context.Request.Path.StartsWithSegments("/api"))
            {
                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                return Task.CompletedTask;
            }
            context.Response.Redirect(context.RedirectUri);
            return Task.CompletedTask;
        };
        options.Events.OnRedirectToAccessDenied = context =>
        {
            // Los endpoints de API responden 403 (p. ej. falta el rol ADMIN) en vez de redirigir al login
            if (context.Request.Path.StartsWithSegments("/api"))
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                return Task.CompletedTask;
            }
            context.Response.Redirect(context.RedirectUri);
            return Task.CompletedTask;
        };
    });

builder.Services.AddAuthorization();
builder.Services.AddAntiforgery(options =>
{
    options.HeaderName = "X-CSRF-TOKEN";
});

// ============================================================================
// 4. CONTROLADORES MVC Y API
// ============================================================================
builder.Services.AddControllersWithViews();

// ============================================================================
// 5. CONFIGURACIÓN DE SWAGGER / OPENAPI
// ============================================================================
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    options.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "EL CAMINO API",
        Version = "v1",
        Description = "API de EL CAMINO. Inicia sesión en la aplicación para acceder a las rutas protegidas. " +
            "Las operaciones de escritura requieren el rol ADMIN y el encabezado antifalsificación X-CSRF-TOKEN, " +
            "que se obtiene en GET /api/gaming-hub/antiforgery. Los recursos se limitan al usuario autenticado.",
        Contact = new OpenApiContact
        {
            Name = "El Camino Team",
            Email = "admin@elcamino.com"
        }
    });
    options.TagActionsBy(api =>
    {
        var controller = api.ActionDescriptor.RouteValues.TryGetValue("controller", out var value)
            ? value
            : null;
        var tag = controller switch
        {
            _ when string.Equals(controller, "Auth", StringComparison.OrdinalIgnoreCase) => "LOGIN",
            _ when controller?.StartsWith("Catalogo", StringComparison.OrdinalIgnoreCase) == true => "CATÁLOGO TECNOLÓGICO",
            _ when controller?.StartsWith("GamingHub", StringComparison.OrdinalIgnoreCase) == true => "GAMING HUB",
            _ => controller ?? "API"
        };
        return [tag];
    });
    var xmlDocumentation = Path.Combine(
        AppContext.BaseDirectory,
        $"{typeof(Program).Assembly.GetName().Name}.xml");
    if (File.Exists(xmlDocumentation))
    {
        options.IncludeXmlComments(xmlDocumentation);
    }
});

var app = builder.Build();

// ============================================================================
// WARMUP DE CONEXIÓN A SUPABASE (Evita el fallo inicial de conexión en frío)
// ============================================================================
try
{
    using var scope = app.Services.CreateScope();
    var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
    var canConnect = dbContext.Database.CanConnect();
    app.Logger.LogInformation("Verificación inicial de base de datos Supabase: {Status}", canConnect ? "Conectado" : "Pendiente");
}
catch (Exception ex)
{
    app.Logger.LogWarning("Calentamiento inicial de BD diferido: {Message}", ex.Message);
}

// ============================================================================
// 6. PIPELINE DE PETICIONES HTTP
// ============================================================================
if (app.Environment.IsDevelopment())
{
    app.UseDeveloperExceptionPage();
}
else
{
    app.UseExceptionHandler("/Home/Error");
    app.UseHsts();
}

// Habilitar Swagger tanto en Desarrollo como para pruebas en localhost
app.UseSwagger();
app.UseSwaggerUI(c =>
{
    c.SwaggerEndpoint("/swagger/v1/swagger.json", "EL CAMINO API v1");
    c.RoutePrefix = "swagger"; // Disponible en /swagger
});

app.UseHttpsRedirection();

// Páginas de error con la identidad del sitio (404, 403…), salvo en la API, que responde JSON
app.UseWhen(
    context => !context.Request.Path.StartsWithSegments("/api"),
    branch => branch.UseStatusCodePagesWithReExecute("/Home/Error", "?code={0}"));

app.UseStaticFiles();

app.UseRouting();

// Middlewares de Autenticación y Autorización en el orden correcto
app.UseAuthentication();
app.UseAuthorization();

// ============================================================================
// 7. ENRUTAMIENTO (La página de inicio es pública; Catálogo, Setup y Gaming Hub exigen sesión)
// ============================================================================
app.MapControllerRoute(
    name: "default",
    pattern: "{controller=Home}/{action=Index}/{id?}");

app.Run();
