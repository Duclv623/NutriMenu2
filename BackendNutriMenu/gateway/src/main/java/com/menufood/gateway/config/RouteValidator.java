package com.menufood.gateway.config;

import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;

@Configuration
@EnableConfigurationProperties(RouteValidator.PublicRoutes.class)
public class RouteValidator {
    private static final Pattern CATALOG_PHOTO = Pattern.compile("/api/food-images/NM_[A-Z]{2}_[0-9]{3}\\.webp");
    @ConfigurationProperties("gateway.security")
    public record PublicRoutes(Map<String, List<String>> publicPaths) {}

    private final PublicRoutes routes;

    public RouteValidator(PublicRoutes routes) {
        this.routes = routes;
    }

    public boolean isPublic(HttpMethod method, String path) {
        if ((method == HttpMethod.GET || method == HttpMethod.HEAD) && CATALOG_PHOTO.matcher(path).matches()) {
            return true;
        }
        return routes.publicPaths() != null
                && routes.publicPaths().getOrDefault(method.name(), List.of()).contains(path);
    }
}
