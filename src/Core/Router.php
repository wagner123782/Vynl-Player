<?php
declare(strict_types=1);
namespace Wagner\ProjetoC\Core;

final class Router
{
    /** @var array<int, array{method:string, pattern:string, handler:callable}> */
    private array $routes = [];

    public function get(string $path, callable $handler): void
    {
        $this->routes[] = ['method' => 'GET', 'pattern' => $path, 'handler' => $handler];
    }

    public function post(string $path, callable $handler): void
    {
        $this->routes[] = ['method' => 'POST', 'pattern' => $path, 'handler' => $handler];
    }

    public function dispatch(string $method, string $uri): void
    {
        $path = parse_url($uri, PHP_URL_PATH) ?: '/';
        foreach ($this->routes as $route) {
            if ($route['method'] !== $method) {
                continue;
            }
            $regex = '#^' . preg_replace('#\{[^}]+\}#', '([^/]+)', $route['pattern']) . '/?$#';
            if (preg_match($regex, $path, $matches)) {
                array_shift($matches);
                $route['handler'](...$matches);
                return;
            }
        }
        http_response_code(404);
        echo '404 - Página não encontrada. <a href="/">Voltar ao início</a>';
    }
}
