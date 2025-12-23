# frozen_string_literal: true

class Internal::Companies::PrVerificationsController < Internal::Companies::BaseController
  def show
    authorize Current.company

    unless Current.company.github_org_connected?
      return render json: { error: "Company has not connected a GitHub organization" }, status: :unprocessable_entity
    end

    result = PrVerificationService.new(company: Current.company, current_user: Current.user).verify_pr(url: params[:url])

    if result[:error]
      render json: { error: result[:error] }, status: :unprocessable_entity
    else
      render json: result
    end
  end
end
