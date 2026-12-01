package com.codemaster.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import com.codemaster.H2MigrationConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:accounts;MODE=MSSQLServer",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=validate"
})
@Import({H2MigrationConfig.class, AccountService.class, AccountServiceTest.Beans.class})
class AccountServiceTest {

    private static final String PASSWORD = "correct horse battery";

    @TestConfiguration
    static class Beans {
        @Bean
        PasswordEncoder passwordEncoder() {
            return new BCryptPasswordEncoder(4);
        }

        @Bean
        Clock clock() {
            return Clock.fixed(Instant.parse("2026-11-30T04:00:00Z"), ZoneOffset.UTC);
        }
    }

    @Autowired
    private AccountService accounts;

    @Test
    void registerNormalisesEmailAndHashesThePassword() {
        AppUser user = accounts.register("  Alice@Example.COM ", "Alice", PASSWORD);

        assertThat(user.getId()).isNotNull();
        assertThat(user.getEmail()).isEqualTo("alice@example.com");
        assertThat(user.getPasswordHash()).isNotEqualTo(PASSWORD).startsWith("$2");
    }

    @Test
    void duplicateEmailIsRejectedWhateverTheCase() {
        accounts.register("bob@example.com", "Bob", PASSWORD);

        assertThatThrownBy(() -> accounts.register("BOB@example.com", "Bob 2", PASSWORD))
                .isInstanceOf(AccountService.EmailAlreadyRegisteredException.class);
    }

    @Test
    void shortPasswordIsRejected() {
        assertThatThrownBy(() -> accounts.register("carol@example.com", "Carol", "short"))
                .isInstanceOf(AccountService.InvalidRegistrationException.class)
                .hasMessageContaining("at least 12");
    }

    @Test
    void passwordOverSeventyTwoBytesIsRejected() {
        String tooLong = "a".repeat(73);

        assertThatThrownBy(() -> accounts.register("dan@example.com", "Dan", tooLong))
                .isInstanceOf(AccountService.InvalidRegistrationException.class)
                .hasMessageContaining("72 bytes");
    }

    @Test
    void invalidEmailIsRejected() {
        assertThatThrownBy(() -> accounts.register("not-an-email", "Eve", PASSWORD))
                .isInstanceOf(AccountService.InvalidRegistrationException.class);
    }

    @Test
    void loginSucceedsWithTheRightPassword() {
        accounts.register("frank@example.com", "Frank", PASSWORD);

        assertThat(accounts.authenticate("FRANK@example.com", PASSWORD).getEmail())
                .isEqualTo("frank@example.com");
    }

    @Test
    void wrongPasswordAndUnknownEmailGiveTheSameError() {
        accounts.register("gina@example.com", "Gina", PASSWORD);

        assertThatThrownBy(() -> accounts.authenticate("gina@example.com", "wrong password here"))
                .isInstanceOf(AccountService.InvalidCredentialsException.class)
                .hasMessage("email or password is incorrect");
        assertThatThrownBy(() -> accounts.authenticate("nobody@example.com", PASSWORD))
                .isInstanceOf(AccountService.InvalidCredentialsException.class)
                .hasMessage("email or password is incorrect");
    }
}
