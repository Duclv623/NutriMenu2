package com.menufood.gateway.filter;

import java.net.ConnectException;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpStatus;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import org.springframework.web.server.ResponseStatusException;
import reactor.core.publisher.Mono;

import static org.junit.jupiter.api.Assertions.*;

class CatalogAvailabilityTest {
    @ParameterizedTest
    @ValueSource(strings = {"/api/foods", "/api/foods/1249"})
    void refusedCatalogConnectionIsReportedAsTemporarilyUnavailable(String path) {
        var filter = new CatalogAvailabilityGatewayFilterFactory().apply(new Object());
        var exchange = MockServerWebExchange.from(MockServerHttpRequest.get(path));
        var refused = new ConnectException("Connection refused");
        var failure = assertThrows(ResponseStatusException.class,
                () -> filter.filter(exchange, request -> Mono.error(refused)).block());
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, failure.getStatusCode());
        assertSame(refused, failure.getCause());
    }
}
