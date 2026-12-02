package com.codemaster.identity;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class AuthControllerTest {

    private static AppUser savedUser(String email) {
        AppUser user = new AppUser(email, "Alice", "secret-hash", Instant.EPOCH);
        try {
            var field = AppUser.class.getDeclaredField("id");
            field.setAccessible(true);
            field.set(user, 7L);
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException(e);
        }
        return user;
    }

    private final AccountService accounts = mock(AccountService.class);
    private final TokenService tokens = mock(TokenService.class);
    private final RefreshTokenService refreshTokens = mock(RefreshTokenService.class);
    private final MockMvc mvc = MockMvcBuilders.standaloneSetup(new AuthController(accounts, tokens, refreshTokens,
            mock(JdbcAccountDataStore.class), java.time.Clock.systemUTC()))
            .build();

    @Test
    void registerReturnsCreatedWithoutTheHash() throws Exception {
        AppUser user = savedUser("alice@example.com");
        when(accounts.register(anyString(), anyString(), anyString())).thenReturn(user);

        mvc.perform(post("/api/v1/auth/register")
                        .contentType("application/json")
                        .content("{\"email\":\"alice@example.com\",\"displayName\":\"Alice\",\"password\":\"correct horse battery\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.email").value("alice@example.com"))
                .andExpect(jsonPath("$.passwordHash").doesNotExist());
    }

    @Test
    void duplicateRegistrationIsConflict() throws Exception {
        when(accounts.register(anyString(), anyString(), anyString()))
                .thenThrow(new AccountService.EmailAlreadyRegisteredException());

        mvc.perform(post("/api/v1/auth/register")
                        .contentType("application/json")
                        .content("{\"email\":\"a@example.com\",\"displayName\":\"A\",\"password\":\"correct horse battery\"}"))
                .andExpect(status().isConflict());
    }

    @Test
    void loginReturnsBearerToken() throws Exception {
        AppUser user = savedUser("alice@example.com");
        when(accounts.authenticate(anyString(), anyString())).thenReturn(user);
        when(tokens.issue(any(AppUser.class))).thenReturn("header.payload.sig");
        when(refreshTokens.issue(any(AppUser.class))).thenReturn(new RefreshTokenService.Issued("raw-refresh", 2592000));

        mvc.perform(post("/api/v1/auth/login")
                        .contentType("application/json")
                        .content("{\"email\":\"alice@example.com\",\"password\":\"correct horse battery\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").value("header.payload.sig"))
                .andExpect(jsonPath("$.tokenType").value("Bearer"))
                .andExpect(jsonPath("$.refreshToken").value("raw-refresh"));
    }

    @Test
    void refreshReturnsANewPairForAValidToken() throws Exception {
        AppUser user = savedUser("alice@example.com");
        when(refreshTokens.rotate("old-refresh")).thenReturn(user);
        when(refreshTokens.issue(any(AppUser.class))).thenReturn(new RefreshTokenService.Issued("new-refresh", 2592000));
        when(tokens.issue(any(AppUser.class))).thenReturn("header.payload.sig");

        mvc.perform(post("/api/v1/auth/refresh")
                        .contentType("application/json")
                        .content("{\"refreshToken\":\"old-refresh\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.refreshToken").value("new-refresh"));
    }

    @Test
    void refreshWithAnInvalidTokenIsUnauthorized() throws Exception {
        when(refreshTokens.rotate(anyString())).thenThrow(new RefreshTokenService.InvalidRefreshException());

        mvc.perform(post("/api/v1/auth/refresh")
                        .contentType("application/json")
                        .content("{\"refreshToken\":\"nope\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void logoutAlwaysReturnsNoContent() throws Exception {
        mvc.perform(post("/api/v1/auth/logout")
                        .contentType("application/json")
                        .content("{\"refreshToken\":\"whatever\"}"))
                .andExpect(status().isNoContent());
    }

    @Test
    void badLoginIsUnauthorised() throws Exception {
        when(accounts.authenticate(anyString(), anyString()))
                .thenThrow(new AccountService.InvalidCredentialsException());

        mvc.perform(post("/api/v1/auth/login")
                        .contentType("application/json")
                        .content("{\"email\":\"x@example.com\",\"password\":\"wrong\"}"))
                .andExpect(status().isUnauthorized());
    }
}
