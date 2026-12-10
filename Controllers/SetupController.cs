using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MS_EL_CAMINO.Services;

namespace MS_EL_CAMINO.Controllers;

/// <summary>
/// Página "Mi Setup PC": la torre, los periféricos y la estación del cuarto,
/// con el visor 3D y un espacio BI por apartado. Los datos los arma <see cref="ISetupService"/>.
/// </summary>
[Authorize]
[ApiExplorerSettings(IgnoreApi = true)]
public class SetupController : Controller
{
    private readonly ISetupService _setup;

    public SetupController(ISetupService setup)
    {
        _setup = setup;
    }

    [HttpGet]
    public async Task<IActionResult> Index()
    {
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId))
        {
            return Forbid();
        }

        var model = await _setup.GetSetupAsync(userId, HttpContext.RequestAborted);
        return View(model);
    }
}
