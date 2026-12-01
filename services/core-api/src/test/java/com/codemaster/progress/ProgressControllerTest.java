package com.codemaster.progress;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.ZoneId;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class ProgressControllerTest {

    @Test
    void returnsDashboardForThePrincipal() throws Exception {
        ProgressService service = mock(ProgressService.class);
        when(service.dashboardFor(eq("alice"), any(ZoneId.class)))
                .thenReturn(new ProgressDashboard(Map.of(), 4, 9, Map.of(), Map.of()));
        MockMvc mvc = MockMvcBuilders.standaloneSetup(new ProgressController(service)).build();

        mvc.perform(get("/api/v1/progress")
                        .principal(() -> "alice")
                        .header("X-Time-Zone", "Asia/Kolkata"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentStreak").value(4))
                .andExpect(jsonPath("$.longestStreak").value(9));
    }

    @Test
    void badTimeZoneIsRejectedAsBadRequest() throws Exception {
        ProgressService service = mock(ProgressService.class);
        MockMvc mvc = MockMvcBuilders.standaloneSetup(new ProgressController(service)).build();

        mvc.perform(get("/api/v1/progress")
                        .principal(() -> "alice")
                        .header("X-Time-Zone", "Not/AZone"))
                .andExpect(status().isBadRequest());
    }
}
