package com.codemaster.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class RefreshTokenServiceTest {

    private static final Instant NOW = Instant.parse("2026-11-30T04:00:00Z");

    private final Map<String, RefreshTokenStore.Stored> byHash = new HashMap<>();
    private final Map<Long, Boolean> revokedById = new HashMap<>();
    private final List<Long> bulkRevoked = new ArrayList<>();
    private Clock clock = Clock.fixed(NOW, ZoneOffset.UTC);
    private RefreshTokenService service;
    private AppUser alice;

    @BeforeEach
    void setUp() throws Exception {
        alice = new AppUser();
        var idField = AppUser.class.getDeclaredField("id");
        idField.setAccessible(true);
        idField.set(alice, 7L);

        RefreshTokenStore store = new RefreshTokenStore() {
            private long next = 1;

            @Override
            public void insert(long userId, String tokenHash, Instant createdAt, Instant expiresAt) {
                long id = next++;
                byHash.put(tokenHash, new Stored(id, userId, expiresAt, false));
            }

            @Override
            public Optional<Stored> findByHash(String tokenHash) {
                RefreshTokenStore.Stored row = byHash.get(tokenHash);
                if (row == null) {
                    return Optional.empty();
                }
                return Optional.of(new Stored(row.id(), row.userId(), row.expiresAt(),
                        revokedById.getOrDefault(row.id(), false)));
            }

            @Override
            public boolean markRevoked(long id, Instant revokedAt) {
                if (revokedById.getOrDefault(id, false)) {
                    return false;
                }
                revokedById.put(id, true);
                return true;
            }

            @Override
            public int revokeAllFor(long userId, Instant revokedAt) {
                bulkRevoked.add(userId);
                int count = 0;
                for (var row : byHash.values()) {
                    if (row.userId() == userId && !revokedById.getOrDefault(row.id(), false)) {
                        revokedById.put(row.id(), true);
                        count++;
                    }
                }
                return count;
            }
        };
        AppUserRepository users = mock(AppUserRepository.class);
        when(users.findById(7L)).thenReturn(Optional.of(alice));
        service = new RefreshTokenService(store, users, clock);
    }

    @Test
    void rotatingATokenReturnsTheUserAndTheOldTokenStopsWorking() {
        String raw = service.issue(alice).token();

        assertThat(service.rotate(raw)).isSameAs(alice);
        assertThatThrownBy(() -> service.rotate(raw)).isInstanceOf(RefreshTokenService.InvalidRefreshException.class);
    }

    @Test
    void presentingARevokedTokenAgainRevokesEveryTokenForTheUser() {
        String first = service.issue(alice).token();
        String second = service.issue(alice).token();
        service.rotate(first);

        assertThatThrownBy(() -> service.rotate(first)).isInstanceOf(RefreshTokenService.InvalidRefreshException.class);
        assertThat(bulkRevoked).containsExactly(7L);
        assertThatThrownBy(() -> service.rotate(second)).isInstanceOf(RefreshTokenService.InvalidRefreshException.class);
    }

    @Test
    void anExpiredTokenIsRejected() {
        String raw = service.issue(alice).token();
        clock = Clock.fixed(NOW.plus(RefreshTokenService.LIFETIME).plusSeconds(1), ZoneOffset.UTC);
        service = new RefreshTokenService(storeFromCurrentMap(), usersReturningAlice(), clock);

        assertThatThrownBy(() -> service.rotate(raw)).isInstanceOf(RefreshTokenService.InvalidRefreshException.class);
    }

    @Test
    void unknownAndBlankTokensAreRejected() {
        assertThatThrownBy(() -> service.rotate("made-up")).isInstanceOf(RefreshTokenService.InvalidRefreshException.class);
        assertThatThrownBy(() -> service.rotate("  ")).isInstanceOf(RefreshTokenService.InvalidRefreshException.class);
        assertThatThrownBy(() -> service.rotate(null)).isInstanceOf(RefreshTokenService.InvalidRefreshException.class);
    }

    @Test
    void logoutRevokesTheTokenAndIsIdempotent() {
        String raw = service.issue(alice).token();

        service.revoke(raw);
        service.revoke(raw);
        service.revoke("never-issued");

        assertThatThrownBy(() -> service.rotate(raw)).isInstanceOf(RefreshTokenService.InvalidRefreshException.class);
    }

    @Test
    void theStoredValueIsAHashNotTheRawToken() {
        String raw = service.issue(alice).token();

        assertThat(byHash.keySet()).doesNotContain(raw);
        assertThat(byHash.keySet()).containsExactly(RefreshTokenService.hash(raw));
    }

    private RefreshTokenStore storeFromCurrentMap() {
        return new RefreshTokenStore() {
            @Override
            public void insert(long userId, String tokenHash, Instant createdAt, Instant expiresAt) {
                byHash.put(tokenHash, new Stored(byHash.size() + 1L, userId, expiresAt, false));
            }

            @Override
            public Optional<Stored> findByHash(String tokenHash) {
                return Optional.ofNullable(byHash.get(tokenHash));
            }

            @Override
            public boolean markRevoked(long id, Instant revokedAt) {
                return true;
            }

            @Override
            public int revokeAllFor(long userId, Instant revokedAt) {
                return 0;
            }
        };
    }

    private AppUserRepository usersReturningAlice() {
        AppUserRepository users = mock(AppUserRepository.class);
        when(users.findById(7L)).thenReturn(Optional.of(alice));
        return users;
    }
}
