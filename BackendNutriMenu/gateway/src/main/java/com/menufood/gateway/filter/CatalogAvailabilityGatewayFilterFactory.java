package com.menufood.gateway.filter;

import java.net.ConnectException;
import org.springframework.cloud.gateway.filter.GatewayFilter;
import org.springframework.cloud.gateway.filter.factory.AbstractGatewayFilterFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
public class CatalogAvailabilityGatewayFilterFactory extends AbstractGatewayFilterFactory<Object> {
    public CatalogAvailabilityGatewayFilterFactory() {
        super(Object.class);
    }

    @Override
    public GatewayFilter apply(Object config) {
        return (exchange, chain) -> chain.filter(exchange)
                .onErrorMap(ConnectException.class, cause -> new ResponseStatusException(
                        HttpStatus.SERVICE_UNAVAILABLE, "Dịch vụ danh mục món ăn tạm thời chưa sẵn sàng.", cause));
    }
}
