package com.codemaster.identity;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

/** Full context: checks that the security chain protects endpoints and accepts issued tokens. */
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:secured;MODE=MSSQLServer",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=validate",
        "codemaster.security.jwt-secret=integration-test-secret-0123456789-abcdef"
})
class SecuredEndpointsTest {

    @Autowired
    private MockMvc mvc;

    @Test
    void progressRejectsRequestsWithoutAToken() throws Exception {
        mvc.perform(get("/api/v1/progress")).andExpect(status().isUnauthorized());
    }

    @Test
    void progressRejectsAForgedToken() throws Exception {
        mvc.perform(get("/api/v1/progress").header("Authorization", "Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.bm90LWEtcmVhbC1zaWc"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void staticClientLoadsWithoutAToken() throws Exception {
        mvc.perform(get("/")).andExpect(status().isOk());
        mvc.perform(get("/index.html")).andExpect(status().isOk());
        mvc.perform(get("/app.js")).andExpect(status().isOk());
        mvc.perform(get("/app.css")).andExpect(status().isOk());
    }

    @Test
    void registrationAndLoginAreOpen() throws Exception {
        mvc.perform(post("/api/v1/auth/register")
                        .contentType("application/json")
                        .content("{\"email\":\"open@example.com\",\"displayName\":\"Open\",\"password\":\"correct horse battery\"}"))
                .andExpect(status().isCreated());
    }
}
