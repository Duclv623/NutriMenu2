package com.menufood.gateway.config;

import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpMethod;
import java.io.IOException;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;

class RouteValidatorTest {
    @Test
    void onlyReadsOfCatalogPhotoFilesArePublic() {
        var routes = new RouteValidator(new RouteValidator.PublicRoutes(null));
        String image = "/api/food-images/NM_ST_001.webp";
        assertTrue(routes.isPublic(HttpMethod.GET, image));
        assertTrue(routes.isPublic(HttpMethod.HEAD, image));
        assertFalse(routes.isPublic(HttpMethod.POST, image));
        assertFalse(routes.isPublic(HttpMethod.GET, "/api/food-images/../foods"));
        assertFalse(routes.isPublic(HttpMethod.GET, image + "/extra"));
        assertFalse(routes.isPublic(HttpMethod.GET, "/api/food-images/private.json"));
        assertFalse(routes.isPublic(HttpMethod.GET, "/api/foods"));
    }

    @Test
    void recoveryEndpointsArePublicOnlyForPost() throws IOException {
        var environment = new StandardEnvironment();
        var yaml = new YamlPropertySourceLoader().load("gateway", new ClassPathResource("application.yml"));
        yaml.forEach(source -> environment.getPropertySources().addFirst(source));
        var routes = new RouteValidator(Binder.get(environment)
                .bind("gateway.security", RouteValidator.PublicRoutes.class).get());
        for (String path : List.of("/api/auth/refresh", "/api/auth/forgot-password", "/api/auth/reset-password/verify", "/api/auth/reset-password",
                "/api/auth/register/verify", "/api/auth/register/resend")) {
            assertTrue(routes.isPublic(HttpMethod.POST, path));
            assertFalse(routes.isPublic(HttpMethod.GET, path));
        }
        assertTrue(routes.isPublic(HttpMethod.GET, "/api/auth/csrf"));
        assertFalse(routes.isPublic(HttpMethod.POST, "/api/auth/logout"));
    }
}
