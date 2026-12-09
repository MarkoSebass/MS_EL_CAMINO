using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MS_EL_CAMINO.Services;
using MS_EL_CAMINO.ViewModels;

namespace MS_EL_CAMINO.Controllers;

/// <summary>
/// Página del Gaming Hub. Las operaciones de datos viven en /api/gaming-hub (GamingHubApiController).
/// </summary>
[Authorize]
[ApiExplorerSettings(IgnoreApi = true)]
public class GamingHubController : Controller
{
    private readonly IGamingHubService _gamingHub;

    public GamingHubController(IGamingHubService gamingHub)
    {
        _gamingHub = gamingHub;
    }

    [HttpGet]
    public async Task<IActionResult> Index()
    {
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId))
        {
            return Forbid();
        }

        var viewer = new GamingHubViewer(userId, User.Identity?.Name ?? string.Empty, User.IsInRole("ADMIN"));
        var cancellationToken = HttpContext.RequestAborted;

        var model = new GamingHubPageViewModel
        {
            Dashboard = await _gamingHub.GetDashboardAsync(viewer, cancellationToken),
            Categorias = viewer.EsAdmin
                ? await _gamingHub.GetCategoriasAsync(cancellationToken)
                : []
        };

        return View(model);
    }
}
