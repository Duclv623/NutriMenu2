package com.menufood.userservice.service;

import com.menufood.userservice.dao.repository.AccountStateRepository;
import com.menufood.userservice.controller.UserActivityController;
import com.menufood.userservice.service.impl.UserActivityServiceImpl;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class PantryTest {
    @Test
    void putGetAndDeleteUseTheCurrentAccountAndValidateTheName() throws Exception {
        var store = mock(AccountStateRepository.class);
        var json = new ObjectMapper();
        var owner = UUID.randomUUID();
        var current = mock(CurrentUserService.class);
        var principal = mock(Authentication.class);
        when(current.id(principal)).thenReturn(owner);
        when(store.load(owner)).thenReturn(new AccountStateRepository.Account(owner, 1, json.createObjectNode()));
        var mvc = MockMvcBuilders.standaloneSetup(
                new UserActivityController(new UserActivityServiceImpl(store, json), current)).build();
        mvc.perform(put("/api/me/pantry/i-5").principal(principal)
                .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\" \"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(put("/api/me/pantry/i-5").principal(principal)
                .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Gạo\"}"))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/me/pantry").principal(principal))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].key").value("i-5"))
                .andExpect(jsonPath("$[0].name").value("Gạo"));
        mvc.perform(delete("/api/me/pantry/i-5").principal(principal)).andExpect(status().isNoContent());
        mvc.perform(get("/api/me/pantry").principal(principal)).andExpect(jsonPath("$").isEmpty());
    }

    @Test
    void stockIsIdempotentAndScopedToTheAuthenticatedAccount() {
        var store = mock(AccountStateRepository.class);
        var json = new ObjectMapper();
        var owner = UUID.randomUUID();
        var other = UUID.randomUUID();
        var state = json.createObjectNode();
        state.putArray("checkedShopping").add("plan:rice");
        when(store.load(owner)).thenReturn(new AccountStateRepository.Account(owner, 1, state));
        when(store.load(other)).thenReturn(new AccountStateRepository.Account(other, 2, json.createObjectNode()));
        var service = new UserActivityServiceImpl(store, json);
        assertTrue(service.pantry(owner).isEmpty());
        service.updatePantry(owner, "i-5", "Gạo");
        service.updatePantry(owner, "i-5", "Gạo tẻ");
        assertEquals(1, service.pantry(owner).size());
        assertEquals("Gạo tẻ", service.pantry(owner).get(0).path("name").asText());
        assertTrue(service.pantry(other).isEmpty());
        assertThrows(ResponseStatusException.class, () -> service.updatePantry(owner, "bad/key", "Muối"));
        service.updatePantry(owner, "i-5", null);
        assertTrue(service.pantry(owner).isEmpty());
        assertEquals("plan:rice", service.shoppingList(owner).get(0).asText());
        verify(store, times(3)).save(any());
    }
}
