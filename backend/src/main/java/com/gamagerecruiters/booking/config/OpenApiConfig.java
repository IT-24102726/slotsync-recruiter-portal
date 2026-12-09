package com.gamagerecruiters.booking.config;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Contact;
import io.swagger.v3.oas.models.info.Info;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    @Bean
    public OpenAPI bookingOpenAPI() {
        return new OpenAPI()
                .info(new Info()
                        .title("Gamage Recruiters — Interview & Meeting Slot Booking API")
                        .description("Shared Asia/Colombo (UTC+05:30) recruiter scheduling API with atomic overlap prevention (Team 405).")
                        .version("1.0.0")
                        .contact(new Contact().name("Gamage Recruiters • Team 405")));
    }
}
